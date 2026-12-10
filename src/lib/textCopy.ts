import { useEditorStore } from "@/store/useEditorStore";
import { readingOrder, visibleLines, visibleRowCount } from "@/lib/ocrText";

const LAYER_SELECTOR = '[data-testid="text-layer"]';

/** Escribe texto plano en el portapapeles del sistema. */
export function copyText(text: string): Promise<void> {
  return navigator.clipboard.writeText(text);
}

/** La capa de texto en la que arranca la selección actual, o null. */
function selectionLayer(sel: Selection | null): Element | null {
  const anchor = sel?.anchorNode;
  if (!sel || !anchor || sel.rangeCount === 0) return null;
  const el = anchor instanceof Element ? anchor : anchor.parentElement;
  return el?.closest(LAYER_SELECTOR) ?? null;
}

/**
 * El texto marcado en la capa, rearmado en filas (como lo copia ⌘C), o "" si no hay. Solo vale
 * con la herramienta Seleccionar: con otra, una selección vieja de la capa no cuenta (⌘C copia
 * la imagen).
 */
export function getLayerSelection(): string {
  if (useEditorStore.getState().tool !== "select") return "";
  const sel = window.getSelection();
  const layer = selectionLayer(sel);
  return layer && sel ? layerSelectionText(layer, sel.getRangeAt(0)) : "";
}

/** Quita la selección si arranca en la capa de texto (una selección de otro lado no se toca). */
export function clearLayerSelection(): void {
  const sel = window.getSelection();
  if (sel && selectionLayer(sel)) sel.removeAllRanges();
}

let keyboardCopyPending = false;

/**
 * ⌘C ya copió el texto marcado desde el teclado. Si el mismo gesto igual disparara el evento
 * `copy` nativo (menú Edición de WKWebView), la capa no vuelve a escribir ni a avisar. La marca
 * dura hasta la próxima tarea: un `copy` posterior (otro gesto) se atiende normalmente.
 */
export function markKeyboardCopy(): void {
  keyboardCopyPending = true;
  setTimeout(() => { keyboardCopyPending = false; }, 0);
}

export function wasKeyboardCopy(): boolean {
  return keyboardCopyPending;
}

/**
 * Rearma como texto plano lo que `range` marca dentro de la capa: de cada línea tocada toma el
 * pedazo marcado (entera si cae toda adentro) y las une como «Capturar texto»: `\t` entre líneas
 * de la misma fila, `\n` entre filas. Las filas vienen de `data-row` en los spans de TextLayer.
 */
export function layerSelectionText(layer: Element, range: Range): string {
  const rows = new Map<string, string[]>();
  for (const span of layer.querySelectorAll<HTMLElement>("span[data-line]")) {
    if (!range.intersectsNode(span)) continue;
    const part = document.createRange();
    part.selectNodeContents(span);
    if (range.compareBoundaryPoints(Range.START_TO_START, part) > 0) part.setStart(range.startContainer, range.startOffset);
    if (range.compareBoundaryPoints(Range.END_TO_END, part) < 0) part.setEnd(range.endContainer, range.endOffset);
    const text = part.toString();
    if (!text) continue;
    const row = span.dataset.row ?? "";
    rows.set(row, [...(rows.get(row) ?? []), text]);
  }
  return [...rows.values()].map((parts) => parts.join("\t")).join("\n");
}

export type CopyAllOutcome =
  | { status: "copied"; lines: number }
  | { status: "reading" }
  | { status: "empty" };

/**
 * Copia todo el texto visible de la imagen (sin las líneas pixeladas) en orden de lectura.
 * Con «copied» dice cuántas líneas (filas, como «Capturar texto») copió. Si todavía se está
 * leyendo («reading»), o hubo error o no hay texto visible («empty»), no toca el portapapeles.
 */
export async function copyAllText(): Promise<CopyAllOutcome> {
  const { textStatus, textLines, pixelatedRects } = useEditorStore.getState();
  if (textStatus === "reading") return { status: "reading" };
  if (textStatus !== "ready") return { status: "empty" };
  const lines = visibleLines(textLines, pixelatedRects);
  if (lines.length === 0) return { status: "empty" };
  await copyText(readingOrder(lines));
  return { status: "copied", lines: visibleRowCount(textLines, pixelatedRects) };
}
