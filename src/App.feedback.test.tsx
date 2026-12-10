import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const { invoke, save, toast } = vi.hoisted(() => ({
  invoke: vi.fn(),
  save: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/api/event", () => ({ listen: () => Promise.resolve(() => {}) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save }));
vi.mock("sonner", () => ({ toast, Toaster: () => null }));
vi.mock("./components/Canvas", () => ({ default: () => null }));

import App from "./App";
import { useLocaleStore } from "@/i18n";
import { useEditorStore } from "@/store/useEditorStore";

const withImage = () => {
  useEditorStore.setState({ imageData: "data:image/png;base64,AAA" });
  useEditorStore.getState().setExportCanvasFn(() => "data:image/png;base64,AAA");
};

beforeEach(() => {
  vi.clearAllMocks();
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }) as unknown as typeof window.matchMedia;
  useEditorStore.setState({ imageData: null, exportCanvasFn: null, isCapturing: false });
});

describe("App: avisos", () => {
  it("pegar sin imagen avisa", async () => {
    invoke.mockRejectedValue("no_image");
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Pegar imagen" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No hay imagen en el portapapeles", { id: "paste" }));
  });

  it("captura cancelada no avisa", async () => {
    invoke.mockRejectedValue("capture_cancelled");
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar área" }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith("capture_area"));
    await waitFor(() => expect(useEditorStore.getState().isCapturing).toBe(false));
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("copiar avisa", async () => {
    invoke.mockResolvedValue(undefined);
    withImage();
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Copiar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Copiado al portapapeles"));
  });

  it("guardar avisa con el nombre del archivo", async () => {
    invoke.mockResolvedValue(undefined);
    save.mockResolvedValue("/tmp/a/captura-1.png");
    withImage();
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Guardado en captura-1.png"));
  });

  it("guardar sugiere nombre del idioma y filtro traducido", async () => {
    invoke.mockResolvedValue(undefined);
    save.mockResolvedValue(null);
    useLocaleStore.getState().setPreference("en");
    withImage();
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /Save|Guardar/ }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const opts = save.mock.calls[0][0];
    expect(opts.defaultPath).toMatch(/^~\/Desktop\/capture-\d+\.png$/);
    expect(opts.filters).toEqual([{ name: "PNG image", extensions: ["png"] }]);
  });

  it("guardar cancelado no avisa", async () => {
    save.mockResolvedValue(null);
    withImage();
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  describe("⌘⇧C (copiar todo el texto)", () => {
    const pressCopyAll = () => fireEvent.keyDown(window, { key: "C", metaKey: true, shiftKey: true });

    beforeEach(() => {
      // El OCR de fondo no termina: el estado del texto es el que pone cada test.
      invoke.mockImplementation(() => new Promise(() => {}));
      withImage();
    });

    it("mientras lee avisa «Todavía se está leyendo el texto»", async () => {
      useEditorStore.setState({ textStatus: "reading", textLines: [], pixelatedRects: [] });
      render(<App />);
      pressCopyAll();
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Todavía se está leyendo el texto", { id: "copyText" }));
      expect(toast.success).not.toHaveBeenCalled();
    });

    it("con error de lectura avisa «No hay texto para copiar»", async () => {
      useEditorStore.setState({ textStatus: "error", textLines: [], pixelatedRects: [] });
      render(<App />);
      pressCopyAll();
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No hay texto para copiar", { id: "copyText" }));
    });

    it("sin texto visible (todo pixelado) avisa «No hay texto para copiar»", async () => {
      useEditorStore.setState({
        textStatus: "ready",
        textLines: [{ text: "Secreto", x: 0.1, y: 0.1, width: 0.2, height: 0.05 }],
        pixelatedRects: [{ x: 0, y: 0, width: 1, height: 1 }],
      });
      render(<App />);
      pressCopyAll();
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No hay texto para copiar", { id: "copyText" }));
    });

    it("con texto copia y avisa la cantidad de filas", async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
      useEditorStore.setState({
        textStatus: "ready",
        pixelatedRects: [],
        textLines: [
          { text: "Nombre", x: 0.1, y: 0.1, width: 0.2, height: 0.05 },
          { text: "Total", x: 0.6, y: 0.1, width: 0.2, height: 0.05 },
        ],
      });
      render(<App />);
      pressCopyAll();
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Texto copiado (1 línea)"));
      expect(writeText).toHaveBeenCalledWith("Nombre\tTotal");
    });
  });
});
