import { useCallback, useEffect, useRef, useState } from "react";
import { fabric } from "fabric";
import { useEditorStore } from "../store/useEditorStore";
import { ToolManager } from "./canvas-tools/ToolManager";
import { Tool } from "../types";
import TextLayer from "./TextLayer";
import { clearLayerSelection } from "@/lib/textCopy";

export default function Canvas() {
  const {
    imageData,
    tool,
    color,
    strokeWidth,
    setExportCanvasFn,
    setIsTextEditing,
    setImageSize,
  } = useEditorStore();

  const canvasElRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  
  const fabricRef = useRef<fabric.Canvas | null>(null);
  const toolManagerRef = useRef<ToolManager | null>(null);
  const scaleRef = useRef(1);
  const naturalSizeRef = useRef({ width: 0, height: 0 });
  /** Tamaño visible del lienzo (px CSS): la capa de texto lo cubre exacto. */
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });

  // Keep mutable refs in sync for the event handlers to avoid stale closures
  const toolRef = useRef(tool);
  const colorRef = useRef(color);
  const strokeWidthRef = useRef(strokeWidth);
  
  useEffect(() => { toolRef.current = tool; }, [tool]);
  useEffect(() => { colorRef.current = color; }, [color]);
  useEffect(() => { strokeWidthRef.current = strokeWidth; }, [strokeWidth]);

  // ── Initialise Fabric canvas ───────────────────────────────────────────────
  useEffect(() => {
    if (!canvasElRef.current) return;

    const canvas = new fabric.Canvas(canvasElRef.current, {
      selection: false,
      renderOnAddRemove: true,
      enableRetinaScaling: true,
      preserveObjectStacking: true,
    });
    fabricRef.current = canvas;
    
    // Instantiate Tool Manager
    toolManagerRef.current = new ToolManager(canvas, {
      onPixelatedChange: (rects) => useEditorStore.getState().setPixelatedRects(rects),
    });

    const wrapper = canvasElRef.current.parentElement;
    if (wrapper) wrapper.classList.add("canvas-shadow");

    return () => {
      toolManagerRef.current?.dispose();
      canvas.dispose();
      fabricRef.current = null;
    };
  }, []);

  // ── Load background image ─────────────────────────────────────────────────
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas || !imageData) return;

    const img = new Image();
    img.onload = () => {
      setImageSize(img.width, img.height);
      const container = containerRef.current;
      if (!container) return;

      const maxW = container.clientWidth - 48;
      const maxH = container.clientHeight - 48;

      const scale = Math.min(1, maxW / img.width, maxH / img.height);
      scaleRef.current = scale;
      naturalSizeRef.current = { width: img.width, height: img.height };

      const cw = Math.round(img.width * scale);
      const ch = Math.round(img.height * scale);

      canvas.setWidth(cw);
      canvas.setHeight(ch);
      setCanvasSize({ width: cw, height: ch });
      canvas.clear();
      
      toolManagerRef.current?.clearHistory();

      const fabricImg = new fabric.Image(img, {
        scaleX: scale,
        scaleY: scale,
        selectable: false,
        evented: false,
        originX: "left",
        originY: "top",
      });

      canvas.setBackgroundImage(fabricImg, () => {
          canvas.renderAll();
          // Save initial state to history after background is loaded
          toolManagerRef.current?.saveState();
      });
    };
    img.src = imageData;
  }, [imageData, setImageSize]);

  // ── Sync tool mode ────────────────────────────────────────────────────────
  useEffect(() => {
    if (toolManagerRef.current) {
        toolManagerRef.current.setTool(tool, color, strokeWidth);
    }
  }, [tool, color, strokeWidth]);

  // ── Register export function ──────────────────────────────────────────────
  useEffect(() => {
    setExportCanvasFn(() => {
      const canvas = fabricRef.current;
      if (!canvas) return "";
      return exportAtNaturalSize(canvas, scaleRef.current, naturalSizeRef.current);
    });
    return () => setExportCanvasFn(null);
  }, [setExportCanvasFn]);

  // ── Undo/Redo & Delete support ─────────────────────────────────────────────
  useEffect(() => {
    const onUndo = () => toolManagerRef.current?.undo();
    const onRedo = () => toolManagerRef.current?.redo();
    
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Delete" && e.key !== "Backspace") return;
      if (e.target instanceof HTMLInputElement) return;
      if ((e.target as Element | null)?.closest?.('[role="dialog"], [role="menu"]')) return;
      
      const canvas = fabricRef.current;
      if (!canvas) return;
      
      const activeObjects = canvas.getActiveObjects();
      if (!activeObjects.length) return;
      
      // Don't delete while editing text
      if (activeObjects.length === 1 && (activeObjects[0] as fabric.IText).isEditing) return;
      
      activeObjects.forEach(obj => canvas.remove(obj));
      canvas.discardActiveObject();
      toolManagerRef.current?.saveState();
      canvas.renderAll();
    };

    window.addEventListener("canvas-undo", onUndo);
    window.addEventListener("canvas-redo", onRedo);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("canvas-undo", onUndo);
      window.removeEventListener("canvas-redo", onRedo);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // ── IText edit state notification ─────────────────────────────────────────
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    
    const onEnter = () => setIsTextEditing(true);
    const onExit  = () => setIsTextEditing(false);
    
    canvas.on("text:editing:entered", onEnter);
    canvas.on("text:editing:exited",  onExit);
    
    return () => {
      canvas.off("text:editing:entered", onEnter);
      canvas.off("text:editing:exited",  onExit);
    };
  }, [setIsTextEditing]);

  // ── Mouse event handlers ──────────────────────────────────────────────────
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;

    const onMouseDown = (e: fabric.IEvent) => {
      // WebKit no borra la selección al hacer clic en el lienzo de Fabric (no seleccionable):
      // sin esto, ⌘C copiaría el texto marcado antes en vez de la imagen.
      clearLayerSelection();
      toolManagerRef.current?.onMouseDown(e, colorRef.current, strokeWidthRef.current);
    };
    const onMouseMove = (e: fabric.IEvent) => toolManagerRef.current?.onMouseMove(e, colorRef.current, strokeWidthRef.current);
    const onMouseUp   = (e: fabric.IEvent) => toolManagerRef.current?.onMouseUp(e, colorRef.current, strokeWidthRef.current);

    canvas.on("mouse:down", onMouseDown);
    canvas.on("mouse:move", onMouseMove);
    canvas.on("mouse:up",   onMouseUp);

    return () => {
      canvas.off("mouse:down", onMouseDown);
      canvas.off("mouse:move", onMouseMove);
      canvas.off("mouse:up",   onMouseUp);
    };
  }, []);

  // ── Hit-test de anotaciones (para que la capa de texto les ceda el mouse) ──
  const hasObjectAt = useCallback((clientX: number, clientY: number) => {
    const canvas = fabricRef.current;
    if (!canvas) return false;
    // findTarget lee clientX/Y y el target (para el scroll de sus ancestros) como en un evento real.
    const e = { clientX, clientY, target: canvas.getSelectionElement(), type: "pointermove" } as unknown as Event;
    return !!canvas.findTarget(e, false);
  }, []);

  // ── Cursor style ──────────────────────────────────────────────────────────
  const cursorMap: Record<Tool, string> = {
    select:    "default",
    arrow:     "crosshair",
    rect:      "crosshair",
    highlight: "crosshair",
    text:      "text",
    pen:       "crosshair",
    pixelate:  "crosshair",
  };

  return (
    <div
      ref={containerRef}
      className="canvas-viewport"
      style={{ cursor: cursorMap[tool] }}
    >
      <div style={{ position: "relative", lineHeight: 0 }}>
        <canvas ref={canvasElRef} />
        <TextLayer width={canvasSize.width} height={canvasSize.height} hasObjectAt={hasObjectAt} />
      </div>
    </div>
  );
}

/**
 * Exporta el lienzo al tamaño exacto de la imagen original.
 *
 * El lienzo en pantalla mide round(original × escala), así que exportar con
 * multiplier = 1/escala puede ganar o perder un píxel por el redondeo. En su
 * lugar se agranda el lienzo (solo el backstore, sin tocar el CSS) al tamaño
 * original y se aplica la escala inversa con el viewportTransform; después se
 * restaura todo en la misma tarea, sin que el navegador llegue a pintarlo.
 */
function exportAtNaturalSize(
  canvas: fabric.Canvas,
  scale: number,
  natural: { width: number; height: number },
): string {
  if (!natural.width || !natural.height) {
    return canvas.toDataURL({ format: "png", multiplier: 1 / scale, enableRetinaScaling: false });
  }
  const prevVpt = (canvas.viewportTransform ?? [1, 0, 0, 1, 0, 0]).slice();
  const prevSize = { width: canvas.getWidth(), height: canvas.getHeight() };
  const k = 1 / scale;
  try {
    canvas.setDimensions(natural, { backstoreOnly: true });
    canvas.viewportTransform = [k, 0, 0, k, 0, 0];
    return canvas.toDataURL({ format: "png", multiplier: 1, enableRetinaScaling: false });
  } finally {
    canvas.setDimensions(prevSize, { backstoreOnly: true });
    canvas.setViewportTransform(prevVpt);
    canvas.requestRenderAll();
  }
}
