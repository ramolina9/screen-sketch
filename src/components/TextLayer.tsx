import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useEditorStore } from "@/store/useEditorStore";
import { readingRows, visibleLines } from "@/lib/ocrText";
import { layoutLine, type LineBox } from "@/lib/textLayout";
import { clearLayerSelection, layerSelectionText, wasKeyboardCopy } from "@/lib/textCopy";
import { textCopiedMessage } from "@/lib/feedback";
import { toast } from "sonner";

interface TextLayerProps {
  /** Tamaño visible del lienzo en px (CSS). */
  width: number;
  height: number;
  /** ¿Hay una anotación del lienzo bajo este punto de la ventana? */
  hasObjectAt: (clientX: number, clientY: number) => boolean;
}

/**
 * Texto reconocido, invisible, sobre la captura: con la herramienta Seleccionar se puede marcar
 * y copiar como en Vista Previa. Las anotaciones tienen prioridad: si hay una bajo el cursor (o
 * no hay texto), la capa deja pasar el mouse al lienzo. Las líneas pixeladas no se renderizan.
 * Los spans van en orden de lectura: un arrastre marca los nodos entre el inicio y el fin.
 * Lo marcado se copia como texto plano rearmado con tabulaciones y saltos de línea (la copia
 * nativa llevaría el HTML con el texto transparente y las líneas pegadas): ⌘C lo escribe desde
 * useShortcuts; el evento `copy` de acá cubre «Copiar» del menú contextual o de Edición.
 */
export default function TextLayer({ width, height, hasObjectAt }: TextLayerProps) {
  const tool = useEditorStore((s) => s.tool);
  const textLines = useEditorStore((s) => s.textLines);
  const pixelatedRects = useEditorStore((s) => s.pixelatedRects);
  const layerRef = useRef<HTMLDivElement>(null);
  // Fabric tiene el mouse hasta que el hit-test dice que hay texto bajo el cursor.
  const [passThrough, setPassThrough] = useState(true);

  const boxes = useMemo(
    () =>
      readingRows(visibleLines(textLines, pixelatedRects)).flatMap((row, r) =>
        row.map((line) => ({ line, row: r, box: layoutLine(line, { width, height }) })),
      ),
    [textLines, pixelatedRects, width, height],
  );

  const active = tool === "select";

  // Al cambiar de herramienta (p. ej. V sin mover el mouse) el mouse vuelve al lienzo.
  useEffect(() => { setPassThrough(true); }, [tool]);

  // Decide, según lo que haya bajo el cursor, si el mouse va al texto o al lienzo.
  // Durante un arrastre (botón apretado) no cambia: ni una selección de texto ni el
  // movimiento de una anotación se cortan al pasar por encima del otro.
  useEffect(() => {
    if (!active) return;
    const onMove = (e: PointerEvent) => {
      if (e.buttons) return;
      const layer = layerRef.current;
      if (!layer) return;
      const rect = layer.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const overText = boxes.some(({ box }) =>
        x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height);
      setPassThrough(!overText || hasObjectAt(e.clientX, e.clientY));
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, [active, boxes, hasObjectAt]);

  // Otra imagen (u otras líneas visibles) u otra herramienta: la selección hecha sobre la capa ya
  // no vale (si quedara, ⌘C copiaría texto viejo en vez de la imagen).
  useEffect(() => {
    if (!active) clearLayerSelection();
  }, [active]);
  useEffect(() => clearLayerSelection(), [boxes]);

  // ⌘C (o «Copiar» del menú) con texto marcado en la capa: solo text/plain, en orden de lectura.
  useEffect(() => {
    const onCopy = (e: ClipboardEvent) => {
      if (useEditorStore.getState().tool !== "select") return;
      const layer = layerRef.current;
      const sel = window.getSelection();
      if (!layer || !sel || sel.rangeCount === 0 || !sel.anchorNode || !layer.contains(sel.anchorNode)) return;
      // Este ⌘C ya escribió el texto desde el teclado (useShortcuts): sin segunda escritura ni aviso.
      if (wasKeyboardCopy()) {
        e.preventDefault();
        return;
      }
      const text = layerSelectionText(layer, sel.getRangeAt(0));
      if (!text || !e.clipboardData) return;
      e.preventDefault();
      e.clipboardData.setData("text/plain", text);
      toast.success(textCopiedMessage());
    };
    document.addEventListener("copy", onCopy);
    return () => document.removeEventListener("copy", onCopy);
  }, []);

  return (
    <div
      ref={layerRef}
      data-testid="text-layer"
      aria-hidden={!active}
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width,
        height,
        overflow: "hidden",
        lineHeight: 1,
        pointerEvents: active && !passThrough ? "auto" : "none",
      }}
    >
      {boxes.map(({ line, row, box }, i) => (
        <LineSpan key={i} text={line.text} row={row} box={box} />
      ))}
    </div>
  );
}

function LineSpan({ text, row, box }: { text: string; row: number; box: LineBox }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [scaleX, setScaleX] = useState<number | null>(null);

  // Estira el texto al ancho que ocupa en la imagen. Sin medida (0) no se transforma.
  useLayoutEffect(() => {
    const measured = ref.current?.scrollWidth ?? 0;
    setScaleX(measured > 0 ? box.width / measured : null);
  }, [text, box.width, box.fontSize]);

  return (
    <span
      ref={ref}
      data-line
      data-row={row}
      style={{
        position: "absolute",
        left: box.left,
        top: box.top,
        height: box.height,
        fontSize: box.fontSize,
        lineHeight: `${box.height}px`,
        color: "transparent",
        whiteSpace: "pre",
        cursor: "text",
        transformOrigin: "0 0",
        transform: scaleX === null ? undefined : `scaleX(${scaleX})`,
      }}
    >
      {text}
    </span>
  );
}
