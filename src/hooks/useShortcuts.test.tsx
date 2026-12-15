import { act, renderHook } from "@testing-library/react";
import { fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useShortcuts } from "./useShortcuts";
import { useEditorStore } from "../store/useEditorStore";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const handlers = () => ({ onCopy: vi.fn(), onCopyAllText: vi.fn(), onPaste: vi.fn(), onSave: vi.fn() });

describe("useShortcuts", () => {
  beforeEach(() => {
    useEditorStore.setState({ tool: "arrow", isTextEditing: false });
    useEditorStore.getState().setImageData("data:image/png;base64,AAAA");
  });

  it("⌘S guarda con imagen y previene el default", () => {
    const h = handlers();
    renderHook(() => useShortcuts(h));
    const notPrevented = fireEvent.keyDown(window, { key: "s", metaKey: true });
    expect(h.onSave).toHaveBeenCalledTimes(1);
    expect(notPrevented).toBe(false);
  });

  it.each([["c", "crop"], ["n", "step"], ["b", "redact"]])("activa %s sin modificadores", (key, tool) => {
    renderHook(() => useShortcuts(handlers()));
    fireEvent.keyDown(window, { key });
    expect(useEditorStore.getState().tool).toBe(tool);
  });

  it("no exporta la imagen completa mientras se previsualiza un recorte", () => {
    const h = handlers();
    useEditorStore.setState({ cropDraft: { x: .1, y: .1, width: .7, height: .7 } });
    renderHook(() => useShortcuts(h));
    fireEvent.keyDown(window, { key: "c", metaKey: true });
    fireEvent.keyDown(window, { key: "c", metaKey: true, shiftKey: true });
    fireEvent.keyDown(window, { key: "s", metaKey: true });
    expect(h.onCopy).not.toHaveBeenCalled();
    expect(h.onCopyAllText).not.toHaveBeenCalled();
    expect(h.onSave).not.toHaveBeenCalled();
    act(() => useEditorStore.setState({ cropDraft: null }));
  });

  it("⌘C copia", () => {
    const h = handlers();
    renderHook(() => useShortcuts(h));
    fireEvent.keyDown(window, { key: "c", metaKey: true });
    expect(h.onCopy).toHaveBeenCalledTimes(1);
  });

  describe("⌘C con texto marcado en la capa", () => {
    const writeText = vi.fn<(text: string) => Promise<void>>();
    let layer: HTMLDivElement;

    beforeEach(() => {
      toast.success.mockReset();
      writeText.mockReset().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
      layer = document.createElement("div");
      layer.setAttribute("data-testid", "text-layer");
      for (const [row, text] of [["0", "Nombre"], ["0", "Total"], ["1", "Juan"]]) {
        const span = document.createElement("span");
        span.setAttribute("data-line", "");
        span.dataset.row = row;
        span.textContent = text;
        layer.appendChild(span);
      }
      document.body.appendChild(layer);
      window.getSelection()!.selectAllChildren(layer);
    });

    afterEach(() => {
      window.getSelection()!.removeAllRanges();
      layer.remove();
    });

    it("con Seleccionar copia el texto rearmado (una sola escritura y un aviso), no la imagen", async () => {
      useEditorStore.setState({ tool: "select" });
      const copyEvents = vi.fn();
      document.addEventListener("copy", copyEvents);
      const h = handlers();
      renderHook(() => useShortcuts(h));
      const notPrevented = fireEvent.keyDown(window, { key: "c", metaKey: true });
      document.removeEventListener("copy", copyEvents);
      expect(notPrevented).toBe(false);
      expect(h.onCopy).not.toHaveBeenCalled();
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(writeText).toHaveBeenCalledWith("Nombre\tTotal\nJuan");
      await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("Texto copiado"));
      expect(toast.success).toHaveBeenCalledTimes(1);
      expect(copyEvents).not.toHaveBeenCalled();
    });

    it("con otra herramienta (selección vieja) copia la imagen", () => {
      useEditorStore.setState({ tool: "arrow" });
      const h = handlers();
      renderHook(() => useShortcuts(h));
      fireEvent.keyDown(window, { key: "c", metaKey: true });
      expect(h.onCopy).toHaveBeenCalledTimes(1);
      expect(writeText).not.toHaveBeenCalled();
    });
  });

  it("⌘C con texto marcado fuera de la capa copia la imagen", () => {
    const p = document.createElement("p");
    p.textContent = "Otro texto";
    document.body.appendChild(p);
    window.getSelection()!.selectAllChildren(p);
    const h = handlers();
    renderHook(() => useShortcuts(h));
    fireEvent.keyDown(window, { key: "c", metaKey: true });
    window.getSelection()!.removeAllRanges();
    p.remove();
    expect(h.onCopy).toHaveBeenCalledTimes(1);
  });

  it("⌘⇧C copia todo el texto y no la imagen", () => {
    const h = handlers();
    renderHook(() => useShortcuts(h));
    const notPrevented = fireEvent.keyDown(window, { key: "C", metaKey: true, shiftKey: true });
    expect(h.onCopyAllText).toHaveBeenCalledTimes(1);
    expect(h.onCopy).not.toHaveBeenCalled();
    expect(notPrevented).toBe(false);
  });

  it("R cambia la herramienta a rect", () => {
    const h = handlers();
    renderHook(() => useShortcuts(h));
    fireEvent.keyDown(window, { key: "r" });
    expect(useEditorStore.getState().tool).toBe("rect");
  });

  it("sin imagen ⌘S no guarda", () => {
    useEditorStore.getState().setImageData(null);
    const h = handlers();
    renderHook(() => useShortcuts(h));
    fireEvent.keyDown(window, { key: "s", metaKey: true });
    expect(h.onSave).not.toHaveBeenCalled();
  });

  it("editando texto no guarda ni cambia de herramienta", () => {
    useEditorStore.getState().setIsTextEditing(true);
    const h = handlers();
    renderHook(() => useShortcuts(h));
    fireEvent.keyDown(window, { key: "s", metaKey: true });
    fireEvent.keyDown(window, { key: "r" });
    expect(h.onSave).not.toHaveBeenCalled();
    expect(useEditorStore.getState().tool).toBe("arrow");
  });

  it.each(["dialog", "menu"])("ignora letras con foco dentro de role=%s", (role) => {
    const h = handlers();
    renderHook(() => useShortcuts(h));
    const el = document.createElement("div");
    el.setAttribute("role", role);
    const inner = document.createElement("button");
    el.appendChild(inner);
    document.body.appendChild(el);
    fireEvent.keyDown(inner, { key: "r" });
    expect(useEditorStore.getState().tool).toBe("arrow");
    el.remove();
  });

  it("⌘Z dispara canvas-undo", () => {
    const undo = vi.fn(); const redo = vi.fn();
    window.addEventListener("canvas-undo", undo);
    window.addEventListener("canvas-redo", redo);
    renderHook(() => useShortcuts(handlers()));
    fireEvent.keyDown(window, { key: "z", metaKey: true });
    window.removeEventListener("canvas-undo", undo);
    window.removeEventListener("canvas-redo", redo);
    expect(undo).toHaveBeenCalledTimes(1);
    expect(redo).not.toHaveBeenCalled();
  });

  it("⇧⌘Z dispara canvas-redo y no canvas-undo", () => {
    const undo = vi.fn(); const redo = vi.fn();
    window.addEventListener("canvas-undo", undo);
    window.addEventListener("canvas-redo", redo);
    renderHook(() => useShortcuts(handlers()));
    fireEvent.keyDown(window, { key: "Z", metaKey: true, shiftKey: true });
    window.removeEventListener("canvas-undo", undo);
    window.removeEventListener("canvas-redo", redo);
    expect(redo).toHaveBeenCalledTimes(1);
    expect(undo).not.toHaveBeenCalled();
  });
});
