import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

import { useImageText } from "./useImageText";
import { useEditorStore } from "@/store/useEditorStore";

const initial = useEditorStore.getState();
const line = { text: "Hola", x: 0.1, y: 0.1, width: 0.2, height: 0.05 };

beforeEach(() => {
  vi.clearAllMocks();
  useEditorStore.setState(initial, true);
});

describe("useImageText", () => {
  it("lee el texto de la imagen al cargarla", async () => {
    invoke.mockResolvedValue([line]);
    renderHook(() => useImageText());
    act(() => useEditorStore.getState().setImageData("data:image/png;base64,AAA"));
    expect(invoke).toHaveBeenCalledWith("recognize_text", { base64Png: "AAA" });
    await waitFor(() => expect(useEditorStore.getState().textStatus).toBe("ready"));
    expect(useEditorStore.getState().textLines).toEqual([line]);
  });

  it("si falla queda en error", async () => {
    invoke.mockRejectedValue("Error de Vision");
    renderHook(() => useImageText());
    act(() => useEditorStore.getState().setImageData("data:image/png;base64,AAA"));
    await waitFor(() => expect(useEditorStore.getState().textStatus).toBe("error"));
  });

  it("descarta el resultado de una imagen que ya se reemplazó", async () => {
    let resolveOld: (v: unknown) => void = () => {};
    invoke.mockImplementationOnce(() => new Promise((r) => { resolveOld = r; }));
    invoke.mockImplementationOnce(() => new Promise(() => {}));
    renderHook(() => useImageText());
    act(() => useEditorStore.getState().setImageData("data:image/png;base64,VIEJA"));
    act(() => useEditorStore.getState().setImageData("data:image/png;base64,NUEVA"));
    await act(async () => resolveOld([line]));
    expect(useEditorStore.getState()).toMatchObject({ textStatus: "reading", textLines: [] });
  });

  it("pegar la misma imagen otra vez no deja la lectura colgada", async () => {
    invoke.mockResolvedValue([line]);
    renderHook(() => useImageText());
    act(() => useEditorStore.getState().setImageData("data:image/png;base64,AAA"));
    await waitFor(() => expect(useEditorStore.getState().textStatus).toBe("ready"));
    act(() => useEditorStore.getState().setImageData("data:image/png;base64,AAA"));
    expect(useEditorStore.getState()).toMatchObject({ textStatus: "ready", textLines: [line] });
  });

  it("sin imagen no lee nada", () => {
    renderHook(() => useImageText());
    expect(invoke).not.toHaveBeenCalled();
  });
});

it("descarta el OCR del original cuando ya está activo el recorte", async () => {
  let finish!: (value: unknown) => void;
  invoke.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
    .mockResolvedValueOnce([{ ...line, text: "Recorte" }]);
  renderHook(() => useImageText());
  act(() => useEditorStore.getState().setImageData("data:image/png;base64,ORIGINAL"));
  act(() => useEditorStore.setState({ croppedSource: "data:image/png;base64,CROP" }));
  await waitFor(() => expect(useEditorStore.getState().textStatus).toBe("ready"));
  expect(invoke).toHaveBeenLastCalledWith("recognize_text", { base64Png: "CROP" });
  await act(async () => finish([line]));
  expect(useEditorStore.getState().textLines.map(l => l.text)).toEqual(["Recorte"]);
});
