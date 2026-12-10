import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import TextLayer from "./TextLayer";
import { markKeyboardCopy } from "@/lib/textCopy";
import { useEditorStore } from "@/store/useEditorStore";
import type { TextLine } from "@/types";

const toastSuccess = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { success: toastSuccess } }));

// Caja 1000×600: "Visible" ocupa x 100–600, y 120–150 px.
const visible: TextLine = { text: "Visible", x: 0.1, y: 0.2, width: 0.5, height: 0.05 };
const secreto: TextLine = { text: "Secreto", x: 0.1, y: 0.6, width: 0.3, height: 0.05 };

beforeEach(() => {
  useEditorStore.setState({
    tool: "select",
    textLines: [visible, secreto],
    pixelatedRects: [{ x: 0.2, y: 0.55, width: 0.1, height: 0.1 }],
  });
});

const layer = () => screen.getByTestId("text-layer");
const renderLayer = (hasObjectAt = () => false) =>
  render(<TextLayer width={1000} height={600} hasObjectAt={hasObjectAt} />);

describe("TextLayer", () => {
  it("con otra herramienta no recibe eventos del mouse", () => {
    useEditorStore.setState({ tool: "arrow" });
    renderLayer();
    expect(layer()).toHaveStyle({ pointerEvents: "none" });
  });

  it("con Seleccionar arranca dejando el mouse al lienzo hasta que el cursor pasa por texto", () => {
    renderLayer();
    expect(layer()).toHaveStyle({ pointerEvents: "none" });
    fireEvent.pointerMove(window, { clientX: 200, clientY: 130 });
    expect(layer()).toHaveStyle({ pointerEvents: "auto" });
  });

  it("al volver a Seleccionar (V) sin mover el mouse, el lienzo tiene el mouse", () => {
    renderLayer();
    fireEvent.pointerMove(window, { clientX: 200, clientY: 130 });
    expect(layer()).toHaveStyle({ pointerEvents: "auto" });
    act(() => useEditorStore.setState({ tool: "arrow" }));
    act(() => useEditorStore.setState({ tool: "select" }));
    expect(layer()).toHaveStyle({ pointerEvents: "none" });
  });

  it("al cambiar a otra herramienta quita la selección hecha en la capa", () => {
    renderLayer();
    const sel = window.getSelection()!;
    sel.selectAllChildren(layer().querySelector("span[data-line]")!);
    act(() => useEditorStore.setState({ tool: "arrow" }));
    expect(sel.rangeCount).toBe(0);
  });

  it("renderiza las líneas visibles y nunca una pixelada", () => {
    renderLayer();
    const spans = layer().querySelectorAll("span[data-line]");
    expect(spans).toHaveLength(1);
    expect(spans[0]).toHaveTextContent("Visible");
    expect(layer()).not.toHaveTextContent("Secreto");
  });

  it("pone los spans en orden de lectura aunque el OCR los dé desordenados", () => {
    useEditorStore.setState({
      pixelatedRects: [],
      textLines: [
        { text: "abajo", x: 0.1, y: 0.5, width: 0.2, height: 0.05 },
        { text: "derecha", x: 0.6, y: 0.1, width: 0.2, height: 0.05 },
        { text: "izquierda", x: 0.1, y: 0.11, width: 0.2, height: 0.05 },
      ],
    });
    renderLayer();
    const texts = [...layer().querySelectorAll("span[data-line]")].map((s) => s.textContent);
    expect(texts).toEqual(["izquierda", "derecha", "abajo"]);
  });

  it("ubica la línea en px y con el texto transparente", () => {
    renderLayer();
    const span = layer().querySelector("span[data-line]") as HTMLElement;
    expect(span).toHaveStyle({ left: "100px", top: "120px", height: "30px", fontSize: "25.5px", color: "rgba(0, 0, 0, 0)" });
  });

  it("con un objeto bajo el cursor cede los eventos al lienzo hasta que deja de haberlo", () => {
    const hasObjectAt = vi.fn(() => true);
    renderLayer(hasObjectAt);
    fireEvent.pointerMove(window, { clientX: 200, clientY: 130 });
    expect(hasObjectAt).toHaveBeenCalledWith(200, 130);
    expect(layer()).toHaveStyle({ pointerEvents: "none" });

    hasObjectAt.mockReturnValue(false);
    fireEvent.pointerMove(window, { clientX: 200, clientY: 130 });
    expect(layer()).toHaveStyle({ pointerEvents: "auto" });
  });

  it("fuera del texto (y sin objeto) deja los eventos al lienzo", () => {
    renderLayer();
    fireEvent.pointerMove(window, { clientX: 800, clientY: 400 });
    expect(layer()).toHaveStyle({ pointerEvents: "none" });
    fireEvent.pointerMove(window, { clientX: 200, clientY: 130 });
    expect(layer()).toHaveStyle({ pointerEvents: "auto" });
  });

  it("no cambia de modo mientras hay un botón apretado (arrastre en curso)", () => {
    const hasObjectAt = vi.fn(() => false);
    renderLayer(hasObjectAt);
    fireEvent.pointerMove(window, { clientX: 200, clientY: 130 });
    expect(layer()).toHaveStyle({ pointerEvents: "auto" });
    hasObjectAt.mockReturnValue(true);
    fireEvent.pointerMove(window, { clientX: 200, clientY: 130, buttons: 1 });
    expect(layer()).toHaveStyle({ pointerEvents: "auto" });
  });

  it("al cambiar las líneas (otra imagen) quita la selección hecha en la capa", () => {
    renderLayer();
    const span = layer().querySelector("span[data-line]")!;
    const sel = window.getSelection()!;
    sel.selectAllChildren(span);
    expect(sel.toString()).toBe("Visible");
    act(() => useEditorStore.setState({ textLines: [], pixelatedRects: [] }));
    expect(sel.rangeCount).toBe(0);
  });

  describe("copiar lo marcado", () => {
    const fakeClipboard = () => ({ setData: vi.fn(), getData: vi.fn(), clearData: vi.fn() });

    beforeEach(() => {
      toastSuccess.mockReset();
      useEditorStore.setState({
        pixelatedRects: [],
        textLines: [
          { text: "Nombre", x: 0.1, y: 0.1, width: 0.2, height: 0.05 },
          { text: "Total", x: 0.6, y: 0.1, width: 0.2, height: 0.05 },
          { text: "Juan Pérez", x: 0.1, y: 0.3, width: 0.2, height: 0.05 },
        ],
      });
    });

    it("escribe solo text/plain, con tabulación en la fila y salto entre filas, y avisa", () => {
      renderLayer();
      window.getSelection()!.selectAllChildren(layer());
      const clipboardData = fakeClipboard();
      const notPrevented = fireEvent.copy(document, { clipboardData });
      expect(notPrevented).toBe(false);
      expect(clipboardData.setData).toHaveBeenCalledTimes(1);
      expect(clipboardData.setData).toHaveBeenCalledWith("text/plain", "Nombre\tTotal\nJuan Pérez");
      expect(toastSuccess).toHaveBeenCalledWith("Texto copiado");
      window.getSelection()!.removeAllRanges();
    });

    it("una selección parcial copia solo ese pedazo", () => {
      renderLayer();
      const text = layer().querySelectorAll("span[data-line]")[2].firstChild!;
      const range = document.createRange();
      range.setStart(text, 5);
      range.setEnd(text, 10);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);
      const clipboardData = fakeClipboard();
      fireEvent.copy(document, { clipboardData });
      expect(clipboardData.setData).toHaveBeenCalledWith("text/plain", "Pérez");
      sel.removeAllRanges();
    });

    it("con otra herramienta no toca la copia nativa", () => {
      renderLayer();
      act(() => useEditorStore.setState({ tool: "arrow" }));
      window.getSelection()!.selectAllChildren(layer());
      const clipboardData = fakeClipboard();
      const notPrevented = fireEvent.copy(document, { clipboardData });
      expect(notPrevented).toBe(true);
      expect(clipboardData.setData).not.toHaveBeenCalled();
      expect(toastSuccess).not.toHaveBeenCalled();
      window.getSelection()!.removeAllRanges();
    });

    it("si el mismo ⌘C ya copió por teclado, no escribe ni avisa de nuevo", () => {
      renderLayer();
      window.getSelection()!.selectAllChildren(layer());
      markKeyboardCopy();
      const clipboardData = fakeClipboard();
      fireEvent.copy(document, { clipboardData });
      expect(clipboardData.setData).not.toHaveBeenCalled();
      expect(toastSuccess).not.toHaveBeenCalled();
      window.getSelection()!.removeAllRanges();
    });

    it("con la selección fuera de la capa no toca la copia nativa", () => {
      renderLayer();
      const p = document.createElement("p");
      p.textContent = "Afuera";
      document.body.appendChild(p);
      window.getSelection()!.selectAllChildren(p);
      const clipboardData = fakeClipboard();
      const notPrevented = fireEvent.copy(document, { clipboardData });
      expect(notPrevented).toBe(true);
      expect(clipboardData.setData).not.toHaveBeenCalled();
      expect(toastSuccess).not.toHaveBeenCalled();
      window.getSelection()!.removeAllRanges();
      p.remove();
    });
  });
});
