import { chord, usePrefs } from "@/store/preferences";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { t } from "@/i18n";
import { fabric } from "fabric";
import { useEditorStore } from "../store/useEditorStore";
import { ToolManager } from "./canvas-tools/ToolManager";
import { Tool } from "../types";
import CropOverlay from "./CropOverlay";
import TextLayer from "./TextLayer";
import { clearLayerSelection } from "@/lib/textCopy";

// Preserve the scale of native-resolution mosaic patches across undo and project reloads.
fabric.Object.NUM_FRACTION_DIGITS = 6;

export default function Canvas({ zoom }: { zoom: number }) {
  const { imageData, resume, tool, color, strokeWidth, setExportCanvasFn, setIsTextEditing, setImageSize } =
    useEditorStore();

  const [menu, setMenu] = useState<{ left: number; top: number } | null>(null);
  function modify(action: "duplicate" | "front" | "back" | "delete") {
    setMenu(null);
    const canvas = fabricRef.current;
    const obj = canvas?.getActiveObject();
    if (!canvas || !obj || obj.type === "activeSelection" || useEditorStore.getState().restoring) return;
    if (action === "duplicate") {
      const snapshot = useEditorStore.getState().snapshot;
      obj.clone(
        (copy: fabric.Object) => {
          if (canvas !== fabricRef.current || snapshot !== useEditorStore.getState().snapshot) return;
          copy.set({ left: (obj.left ?? 0) + 16, top: (obj.top ?? 0) + 16, selectable: true, evented: true });
          canvas.add(copy);
          canvas.setActiveObject(copy);
          canvas.fire("object:modified", { target: copy });
          canvas.requestRenderAll();
        },
        ["data"],
      );
      return;
    }
    if (action === "front") canvas.bringToFront(obj);
    if (action === "back") canvas.sendToBack(obj);
    if (action === "delete") {
      canvas.discardActiveObject();
      canvas.remove(obj);
    }
    toolManagerRef.current?.saveState();
    canvas.requestRenderAll();
  }
  useEffect(() => {
    const view = containerRef.current!;
    let space = false;
    let drag: number[] | null = null;
    const reset = () => {
      space = false;
      drag = null;
      view.style.removeProperty("cursor");
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
      if (
        e.code === "Space" &&
        !useEditorStore.getState().isTextEditing &&
        !document.querySelector('[role="dialog"]') &&
        !(e.target instanceof Element && e.target.closest("button,input,textarea,[role=menu]"))
      ) {
        e.preventDefault();
        space = true;
        view.style.cursor = "grab";
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space" && space) reset();
    };
    const down = (e: PointerEvent) => {
      if (!space) return;
      e.preventDefault();
      e.stopPropagation();
      drag = [e.clientX + view.scrollLeft, e.clientY + view.scrollTop];
      view.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (drag) view.scrollTo(drag[0] - e.clientX, drag[1] - e.clientY);
    };
    const end = () => {
      drag = null;
    };
    const duplicate = () => modify("duplicate");
    const close = (e: PointerEvent) => {
      if (!(e.target as Element)?.closest?.("[data-annotation-menu]")) setMenu(null);
    };
    window.addEventListener("canvas-duplicate", duplicate);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", reset);
    window.addEventListener("pointerdown", close, true);
    view.addEventListener("pointerdown", down, true);
    view.addEventListener("pointermove", move);
    view.addEventListener("lostpointercapture", end);
    return () => {
      window.removeEventListener("canvas-duplicate", duplicate);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", reset);
      window.removeEventListener("pointerdown", close, true);
      view.removeEventListener("pointerdown", down, true);
      view.removeEventListener("pointermove", move);
      view.removeEventListener("lostpointercapture", end);
    };
  }, []);
  const canvasElRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const fabricRef = useRef<fabric.Canvas | null>(null);
  const toolManagerRef = useRef<ToolManager | null>(null);
  const scaleRef = useRef(1);
  const original = useRef<HTMLImageElement | null>(null);
  const naturalSizeRef = useRef({ width: 0, height: 0 });
  /** Tamaño visible del lienzo (px CSS): la capa de texto lo cubre exacto. */
  const [fit, setFit] = useState({ width: 0, height: 0 });
  const width = Math.round((fit.width * zoom) / 100);
  const height = Math.round((fit.height * zoom) / 100);

  // El zoom es relativo al ajuste. El historial permanece en las coordenadas de Fabric.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => {
      const natural = naturalSizeRef.current;
      if (!natural.width) return;
      const scale = Math.min(
        1,
        (container.clientWidth - 48) / natural.width,
        (container.clientHeight - 48) / natural.height,
      );
      setFit({ width: natural.width * scale, height: natural.height * scale });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Keep mutable refs in sync for the event handlers to avoid stale closures
  const colorRef = useRef(color);
  const strokeWidthRef = useRef(strokeWidth);

  useEffect(() => {
    colorRef.current = color;
  }, [color]);
  useEffect(() => {
    strokeWidthRef.current = strokeWidth;
  }, [strokeWidth]);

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
      onStep: (nextStep) => {
        if (fabricRef.current === canvas) useEditorStore.setState({ nextStep });
      },
      onCrop: (crop) => {
        const img = original.current;
        const container = containerRef.current;
        if (fabricRef.current !== canvas || !img || !container) return;
        const { x, y, width, height } = crop ?? { x: 0, y: 0, width: img.width, height: img.height };
        const scale = scaleRef.current;
        naturalSizeRef.current = { width, height };
        setImageSize(width, height);
        const fitScale = Math.min(
          1,
          (container.clientWidth - 48) / width,
          (container.clientHeight - 48) / height,
        );
        setFit({ width: width * fitScale, height: height * fitScale });
        canvas.setDimensions({
          width: Math.max(1, Math.round(width * scale)),
          height: Math.max(1, Math.round(height * scale)),
        });
        canvas.backgroundImage = new fabric.Image(img, {
          cropX: x,
          cropY: y,
          width,
          height,
          scaleX: scale,
          scaleY: scale,
          originX: "left",
          originY: "top",
          selectable: false,
          evented: false,
        });
        // El OCR se ejecuta únicamente sobre la región original, sin las anotaciones.
        let croppedSource = null;
        if (crop) {
          const region = Object.assign(document.createElement("canvas"), { width, height });
          region.getContext("2d")!.drawImage(img, x, y, width, height, 0, 0, width, height);
          croppedSource = region.toDataURL("image/png");
        }
        useEditorStore.setState({ croppedSource, textLines: [], textStatus: "reading", cropDraft: null });
      },
      onSnapshot: (snapshot, restoring) => {
        if (fabricRef.current === canvas) {
          useEditorStore.setState(restoring ? { snapshot, restoring } : { snapshot, restoring, resume: null });
        }
      },
      onHistoryChange: (canUndo, canRedo) => {
        if (fabricRef.current === canvas) useEditorStore.setState({ canUndo, canRedo });
      },
      onPixelatedChange: (rects) => {
        if (fabricRef.current === canvas) useEditorStore.getState().setPixelatedRects(rects);
      },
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
      original.current = img;
      setImageSize(img.width, img.height);
      const container = containerRef.current;
      if (!container) return;

      const maxW = container.clientWidth - 48;
      const maxH = container.clientHeight - 48;

      const record = useEditorStore.getState().resume;
      const fitScale = Math.min(1, maxW / img.width, maxH / img.height);
      // Las coordenadas de Fabric pertenecen al tamaño de la ventana al crear la captura.
      const scale = record?.scale ?? fitScale;
      scaleRef.current = scale;
      naturalSizeRef.current = { width: img.width, height: img.height };

      const cw = Math.round(img.width * scale);
      const ch = Math.round(img.height * scale);

      canvas.setWidth(cw);
      canvas.setHeight(ch);
      setFit({ width: img.width * fitScale, height: img.height * fitScale });
      canvas.clear();

      if (!record) toolManagerRef.current?.clearHistory();

      const fabricImg = new fabric.Image(img, {
        scaleX: scale,
        scaleY: scale,
        selectable: false,
        evented: false,
        originX: "left",
        originY: "top",
      });

      canvas.setBackgroundImage(fabricImg, () => {
        if (record) {
          toolManagerRef.current?.restoreSession(record.edits);
        } else {
          canvas.renderAll();
          toolManagerRef.current?.saveState();
          useEditorStore.setState({ savedSnapshot: useEditorStore.getState().snapshot });
        }
      });
    };
    img.onerror = () => {
      if (!useEditorStore.getState().resume) return;
      useEditorStore.getState().setImageData(null);
      toast.error(t().history.failed);
    };
    img.src = imageData;
    return () => {
      img.onload = img.onerror = null;
    };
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
    const archiveFn = () => {
      const canvas = fabricRef.current;
      const manager = toolManagerRef.current;
      const { captureId, imageData, imageInfo, savedSnapshot } = useEditorStore.getState();
      if (!canvas || !manager || !imageInfo?.width || !imageData || !original.current) return null;
      const active = canvas.getActiveObject();
      if (active instanceof fabric.IText && active.isEditing) active.exitEditing();
      const edits = manager.exportSession();
      if (edits.index < 0) return null;
      const preview = canvas.toDataURL({
        format: "png",
        multiplier: Math.min(1, 360 / Math.max(canvas.getWidth(), canvas.getHeight())),
        enableRetinaScaling: false,
      });
      return {
        id: captureId,
        imageData,
        savedSnapshot,
        preview,
        edits,
        scale: scaleRef.current,
        width: imageInfo.width,
        height: imageInfo.height,
        capturedAt: imageInfo.capturedAt.getTime(),
      };
    };
    useEditorStore.setState({ archiveFn });
    return () => useEditorStore.setState({ exportCanvasFn: null, archiveFn: null });
  }, [setExportCanvasFn]);

  // ── Undo/Redo & Delete support ─────────────────────────────────────────────
  useEffect(() => {
    const onCrop = () => {
      const { cropDraft, tool, restoring, setTool } = useEditorStore.getState();
      const img = original.current;
      if (tool !== "crop" || !cropDraft || !img || restoring) return;
      toolManagerRef.current?.applyCrop(
        cropDraft,
        {
          x: 0,
          y: 0,
          width: img.width,
          height: img.height,
        },
        scaleRef.current,
      );
      setTool("select");
    };
    const onRestart = () => toolManagerRef.current?.restartSteps();
    const onUndo = () => {
      if (useEditorStore.getState().cropDraft) useEditorStore.setState({ cropDraft: null });
      else toolManagerRef.current?.undo();
    };
    const onRedo = () => {
      useEditorStore.setState({ cropDraft: null });
      toolManagerRef.current?.redo();
    };

    const onKey = (e: KeyboardEvent) => {
      if (chord(e) !== usePrefs.getState().keys.delete || document.querySelector('[role="dialog"]')) return;
      if (e.target instanceof HTMLInputElement) return;
      if ((e.target as Element | null)?.closest?.('[role="dialog"], [role="menu"]')) return;

      const canvas = fabricRef.current;
      if (!canvas) return;

      const activeObjects = canvas.getActiveObjects();
      if (!activeObjects.length) return;

      // Don't delete while editing text
      if (activeObjects.length === 1 && (activeObjects[0] as fabric.IText).isEditing) return;

      e.preventDefault();
      activeObjects.forEach((obj) => canvas.remove(obj));
      canvas.discardActiveObject();
      toolManagerRef.current?.saveState();
      canvas.renderAll();
    };

    window.addEventListener("canvas-crop", onCrop);
    window.addEventListener("restart-steps", onRestart);
    window.addEventListener("canvas-undo", onUndo);
    window.addEventListener("canvas-redo", onRedo);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("canvas-crop", onCrop);
      window.removeEventListener("restart-steps", onRestart);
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
    const onExit = () => setIsTextEditing(false);

    canvas.on("text:editing:entered", onEnter);
    canvas.on("text:editing:exited", onExit);

    return () => {
      canvas.off("text:editing:entered", onEnter);
      canvas.off("text:editing:exited", onExit);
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
    const onMouseMove = (e: fabric.IEvent) =>
      toolManagerRef.current?.onMouseMove(e, colorRef.current, strokeWidthRef.current);
    const onMouseUp = (e: fabric.IEvent) =>
      toolManagerRef.current?.onMouseUp(e, colorRef.current, strokeWidthRef.current);

    canvas.on("mouse:down", onMouseDown);
    canvas.on("mouse:move", onMouseMove);
    canvas.on("mouse:up", onMouseUp);

    return () => {
      canvas.off("mouse:down", onMouseDown);
      canvas.off("mouse:move", onMouseMove);
      canvas.off("mouse:up", onMouseUp);
    };
  }, []);

  // ── Hit-test de anotaciones (para que la capa de texto les ceda el mouse) ──
  const hasObjectAt = useCallback((clientX: number, clientY: number) => {
    const canvas = fabricRef.current;
    if (!canvas) return false;
    // findTarget lee clientX/Y y el target (para el scroll de sus ancestros) como en un evento real.
    const e = {
      clientX,
      clientY,
      target: canvas.getSelectionElement(),
      type: "pointermove",
    } as unknown as Event;
    return !!canvas.findTarget(e, false);
  }, []);

  // ── Cursor style ──────────────────────────────────────────────────────────
  const cursorMap: Record<Tool, string> = {
    select: "default",
    arrow: "crosshair",
    ellipse: "crosshair",
    rect: "crosshair",
    highlight: "crosshair",
    text: "text",
    pen: "crosshair",
    pixelate: "crosshair",
    step: "crosshair",
    redact: "crosshair",
    crop: "crosshair",
  };

  return (
    <div
      onContextMenu={(e) => {
        const canvas = fabricRef.current;
        if (tool !== "select" || !canvas || useEditorStore.getState().isTextEditing) return;
        const target = canvas.findTarget(e.nativeEvent, false);
        if (!target || target.type === "activeSelection") return;
        e.preventDefault();
        canvas.setActiveObject(target);
        canvas.requestRenderAll();
        setMenu({ left: Math.min(innerWidth - 210, e.clientX), top: Math.min(innerHeight - 180, e.clientY) });
      }}
      ref={containerRef}
      className="canvas-viewport"
      style={{ cursor: cursorMap[tool], visibility: resume ? "hidden" : "visible" }}
    >
      {menu && (
        <div
          role="menu"
          data-annotation-menu
          className="fixed z-40 grid w-48 rounded-xl border bg-card p-1 text-sm shadow-lg"
          style={menu}
        >
          {(["duplicate", "front", "back", "delete"] as const).map((a) => (
            <button
              role="menuitem"
              key={a}
              className="rounded-lg px-3 py-2 text-left hover:bg-accent"
              onClick={() => modify(a)}
            >
              {a === "delete" ? t().shortcuts.delete : t().extra[a]}
            </button>
          ))}
        </div>
      )}
      <div style={{ position: "relative", lineHeight: 0, margin: "auto", flex: "none", width, height }}>
        <canvas ref={canvasElRef} />
        <TextLayer width={width} height={height} hasObjectAt={hasObjectAt} />
        {tool === "crop" && <CropOverlay />}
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
