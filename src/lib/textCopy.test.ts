import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { clearLayerSelection, copyAllText, getLayerSelection, layerSelectionText, markKeyboardCopy, wasKeyboardCopy } from "@/lib/textCopy";
import { useEditorStore } from "@/store/useEditorStore";

/** Arma una capa con spans `[fila, texto]` como los de TextLayer (en orden de lectura). */
function makeLayer(spans: [number, string][]): HTMLDivElement {
  const layer = document.createElement("div");
  layer.setAttribute("data-testid", "text-layer");
  for (const [row, text] of spans) {
    const span = document.createElement("span");
    span.setAttribute("data-line", "");
    span.dataset.row = String(row);
    span.textContent = text;
    layer.appendChild(span);
  }
  document.body.appendChild(layer);
  return layer;
}

const textOf = (layer: Element, i: number) => layer.querySelectorAll("span[data-line]")[i].firstChild!;

afterEach(() => {
  window.getSelection()!.removeAllRanges();
  document.body.innerHTML = "";
});

describe("layerSelectionText", () => {
  it("dos líneas de la misma fila van separadas por tabulación", () => {
    const layer = makeLayer([[0, "Nombre"], [0, "Total"]]);
    const range = document.createRange();
    range.selectNodeContents(layer);
    expect(layerSelectionText(layer, range)).toBe("Nombre\tTotal");
  });

  it("filas distintas van separadas por salto de línea", () => {
    const layer = makeLayer([[0, "a"], [0, "b"], [1, "c"]]);
    const range = document.createRange();
    range.selectNodeContents(layer);
    expect(layerSelectionText(layer, range)).toBe("a\tb\nc");
  });

  it("una selección dentro de una línea da solo ese pedazo", () => {
    const layer = makeLayer([[0, "Hola mundo"]]);
    const range = document.createRange();
    range.setStart(textOf(layer, 0), 5);
    range.setEnd(textOf(layer, 0), 10);
    expect(layerSelectionText(layer, range)).toBe("mundo");
  });

  it("toma el final de la primera línea y el principio de la última", () => {
    const layer = makeLayer([[0, "uno dos"], [1, "tres"], [2, "cuatro cinco"]]);
    const range = document.createRange();
    range.setStart(textOf(layer, 0), 4);
    range.setEnd(textOf(layer, 2), 6);
    expect(layerSelectionText(layer, range)).toBe("dos\ntres\ncuatro");
  });

  it("no incluye las líneas fuera de la selección", () => {
    const layer = makeLayer([[0, "a"], [1, "b"], [2, "c"]]);
    const range = document.createRange();
    range.selectNodeContents(layer.children[1]);
    expect(layerSelectionText(layer, range)).toBe("b");
  });
});

describe("getLayerSelection", () => {
  beforeEach(() => useEditorStore.setState({ tool: "select" }));

  it("con Seleccionar devuelve lo marcado en la capa, rearmado en filas", () => {
    const layer = makeLayer([[0, "Nombre"], [0, "Total"], [1, "Juan"]]);
    window.getSelection()!.selectAllChildren(layer);
    expect(getLayerSelection()).toBe("Nombre\tTotal\nJuan");
  });

  it("fuera de la capa devuelve vacío", () => {
    makeLayer([[0, "Hola"]]);
    const p = document.createElement("p");
    p.textContent = "Afuera";
    document.body.appendChild(p);
    window.getSelection()!.selectAllChildren(p);
    expect(getLayerSelection()).toBe("");
  });

  it("con otra herramienta ignora una selección vieja de la capa", () => {
    const layer = makeLayer([[0, "Hola"]]);
    window.getSelection()!.selectAllChildren(layer.children[0]);
    useEditorStore.setState({ tool: "arrow" });
    expect(getLayerSelection()).toBe("");
  });
});

describe("clearLayerSelection", () => {
  it("quita la selección si arranca en la capa", () => {
    const layer = makeLayer([[0, "Hola"]]);
    window.getSelection()!.selectAllChildren(layer.children[0]);
    clearLayerSelection();
    expect(window.getSelection()!.rangeCount).toBe(0);
  });

  it("no toca una selección fuera de la capa", () => {
    makeLayer([[0, "Hola"]]);
    const p = document.createElement("p");
    p.textContent = "Afuera";
    document.body.appendChild(p);
    window.getSelection()!.selectAllChildren(p);
    clearLayerSelection();
    expect(window.getSelection()!.toString()).toBe("Afuera");
  });
});

describe("markKeyboardCopy / wasKeyboardCopy", () => {
  it("marca la copia por teclado solo para el mismo gesto", () => {
    vi.useFakeTimers();
    try {
      expect(wasKeyboardCopy()).toBe(false);
      markKeyboardCopy();
      expect(wasKeyboardCopy()).toBe(true);
      vi.advanceTimersByTime(0);
      expect(wasKeyboardCopy()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("copyAllText", () => {
  const writeText = vi.fn<(text: string) => Promise<void>>();

  beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  });

  it("copia en orden de lectura y nunca una línea pixelada", async () => {
    useEditorStore.setState({
      textStatus: "ready",
      textLines: [
        { text: "abajo", x: 0.1, y: 0.5, width: 0.2, height: 0.05 },
        { text: "Secreto", x: 0.1, y: 0.8, width: 0.2, height: 0.05 },
        { text: "derecha", x: 0.6, y: 0.1, width: 0.2, height: 0.05 },
        { text: "izquierda", x: 0.1, y: 0.11, width: 0.2, height: 0.05 },
      ],
      pixelatedRects: [{ x: 0.15, y: 0.79, width: 0.05, height: 0.05 }],
    });
    // 3 líneas visibles en 2 filas: cuenta filas, como «Capturar texto».
    await expect(copyAllText()).resolves.toEqual({ status: "copied", lines: 2 });
    expect(writeText).toHaveBeenCalledWith("izquierda\tderecha\nabajo");
    expect(writeText.mock.calls[0][0]).not.toContain("Secreto");
  });

  it("sin líneas visibles no escribe nada", async () => {
    useEditorStore.setState({
      textStatus: "ready",
      textLines: [{ text: "Secreto", x: 0.1, y: 0.8, width: 0.2, height: 0.05 }],
      pixelatedRects: [{ x: 0, y: 0, width: 1, height: 1 }],
    });
    await expect(copyAllText()).resolves.toEqual({ status: "empty" });
    expect(writeText).not.toHaveBeenCalled();
  });

  it("mientras lee o con error no escribe nada", async () => {
    const textLines = [{ text: "Hola", x: 0.1, y: 0.1, width: 0.2, height: 0.05 }];
    useEditorStore.setState({ textStatus: "reading", textLines, pixelatedRects: [] });
    await expect(copyAllText()).resolves.toEqual({ status: "reading" });
    useEditorStore.setState({ textStatus: "error", textLines, pixelatedRects: [] });
    await expect(copyAllText()).resolves.toEqual({ status: "empty" });
    expect(writeText).not.toHaveBeenCalled();
  });
});
