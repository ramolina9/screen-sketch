import { usePrefs } from "@/store/preferences";
import type { EditSession } from "@/store/captureHistory";
import { fabric } from "fabric";
import { NormRect, Tool } from "../../types";
import { cropBounds, type CropBounds } from "@/lib/crop";
import { RedactTool } from "./RedactTool";
import { StepTool } from "./StepTool";
import { BaseTool } from "./BaseTool";
import { ArrowTool } from "./ArrowTool";
import { RectTool } from "./RectTool";
import { HighlightTool } from "./HighlightTool";
import { PixelateTool } from "./PixelateTool";
import { TextTool } from "./TextTool";
import { PenTool } from "./PenTool";
import { SelectTool } from "./SelectTool";

export interface ToolManagerOptions {
  onCrop?: (bounds: CropBounds | null) => void;
  onStep?: (next: number) => void;
  onSnapshot?: (snapshot: string, restoring: boolean) => void;
  onHistoryChange?: (canUndo: boolean, canRedo: boolean) => void;
  /** Rectángulos normalizados que deben excluirse del OCR. */
  onPixelatedChange?: (rects: NormRect[]) => void;
}

export class ToolManager {
  private tools: Record<Tool, BaseTool>;
  private step: StepTool;
  private crop: CropBounds | null = null;
  private activeToolId: Tool = "arrow";
  private static readonly MAX_UNDO = 80;
  private history: string[] = [];
  private historyIndex: number = -1;
  private isHistoryProcessing: boolean = false;

  constructor(private canvas: fabric.Canvas, private options: ToolManagerOptions = {}) {
    this.step = new StepTool(canvas, () => this.saveState());
    this.tools = {
      step: this.step,
      crop: new SelectTool(canvas, () => {}),
      redact: new RedactTool(canvas, () => {
        this.saveState();
        this.notifyPixelated();
      }),
      arrow: new ArrowTool(canvas, () => this.saveState()),
      ellipse: new RectTool(canvas,()=>this.saveState(),true),
      rect: new RectTool(canvas, () => this.saveState()),
      highlight: new HighlightTool(canvas, () => this.saveState()),
      pixelate: new PixelateTool(canvas, () => {
        this.saveState();
        this.notifyPixelated();
      }),
      text: new TextTool(canvas, () => this.saveState()),
      pen: new PenTool(canvas, () => this.saveState()),
      select: new SelectTool(canvas, () => this.saveState()),
    };

    // Keep history tracking on modifications
    this.canvas.on("object:modified", () => {
      this.saveState();
      this.notifyPixelated();
    });
    // Durante undo/redo loadFromJSON vacía el lienzo antes de reconstruirlo: avisar ahí
    // publicaría [] con el pixelado todavía en pantalla. El aviso final lo hace loadHistory.
    this.canvas.on("object:removed", () => {
      if (!this.isHistoryProcessing) this.notifyPixelated();
    });

    // Al estirar un recuadro, la escala pasa a ancho y alto: así el radio de
    // las esquinas no crece (el grosor del borde ya lo cuida strokeUniform).
    this.canvas.on("object:scaling", (e) => {
      const t = e.target;
      if (!t || t.type !== "rect") return;
      t.set({
        width: (t.width ?? 0) * (t.scaleX ?? 1),
        height: (t.height ?? 0) * (t.scaleY ?? 1),
        scaleX: 1,
        scaleY: 1,
      });
    });
  }

  setTool(toolId: Tool, color: string, strokeWidth: number) {
    if (this.activeToolId && this.tools[this.activeToolId]) {
      this.tools[this.activeToolId].deactivate();
    }
    if (toolId === "crop" || toolId === "redact" || toolId === "step") {
      this.canvas.discardActiveObject();
    }
    this.activeToolId = toolId;
    
    // Reset defaults before activating next
    this.canvas.isDrawingMode = false;
    this.canvas.selection = false;
    
    if (this.tools[this.activeToolId]) {
      this.tools[this.activeToolId].activate(color, strokeWidth);
    }
    
    this.canvas.renderAll();
  }

  restartSteps() {
    this.step.next = usePrefs.getState().start;
    this.options.onStep?.(this.step.next);
  }

  applyCrop(selection: NormRect, original: CropBounds, scale: number) {
    if (this.isHistoryProcessing) return;
    const parent = this.crop ?? original;
    const bounds = cropBounds(parent, selection);
    if (bounds.width < 1 || bounds.height < 1 ||
        (bounds.width === parent.width && bounds.height === parent.height)) return;
    this.canvas.discardActiveObject();
    const dx = (bounds.x - parent.x) * scale;
    const dy = (bounds.y - parent.y) * scale;
    for (const obj of this.canvas.getObjects()) {
      const b = obj.getBoundingRect(true, true);
      if (b.left + b.width <= dx || b.top + b.height <= dy ||
          b.left >= dx + bounds.width * scale || b.top >= dy + bounds.height * scale) {
        this.canvas.remove(obj);
      } else {
        obj.set({ left: (obj.left ?? 0) - dx, top: (obj.top ?? 0) - dy }).setCoords();
      }
    }
    this.crop = bounds;
    this.options.onCrop?.(bounds);
    this.notifyPixelated();
    this.saveState();
    this.canvas.renderAll();
  }

  /** Tanto los mosaicos como las máscaras opacas excluyen el texto cubierto. */
  private notifyPixelated() {
    const notify = this.options.onPixelatedChange;
    if (!notify) return;
    const cw = this.canvas.getWidth();
    const ch = this.canvas.getHeight();
    if (!cw || !ch) return notify([]);
    const rects = this.canvas
      .getObjects()
      .filter((o) => o.data?.kind === "pixelate" || o.data?.kind === "redact")
      .map((o) => {
        // En selecciones múltiples las coordenadas de cada objeto son locales al grupo.
        if (o.group) {
          const transform = o.group.calcTransformMatrix();
          const points = o.getCoords(true, true).map(p => fabric.util.transformPoint(p, transform));
          const xs = points.map(p => p.x / cw);
          const ys = points.map(p => p.y / ch);
          const x = Math.min(...xs), y = Math.min(...ys);
          return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
        }
        const b = o.getBoundingRect(true, true);
        return { x: b.left / cw, y: b.top / ch, width: b.width / cw, height: b.height / ch };
      });
    notify(rects);
  }

  getTool(): BaseTool {
    return this.tools[this.activeToolId];
  }

  // --- External Mouse events to delegate ---
  // Si el gesto empieza sobre una anotación (o sobre sus controles), Fabric se
  // encarga de moverla o redimensionarla: la herramienta no dibuja nada nuevo.
  private gestureOnObject = false;

  onMouseDown(e: fabric.IEvent<Event>, color: string, strokeWidth: number) {
    this.gestureOnObject = this.isHistoryProcessing || Boolean(e.target);
    if (this.gestureOnObject) return;
    this.getTool()?.onMouseDown(e, color, strokeWidth);
  }

  onMouseMove(e: fabric.IEvent<Event>, color: string, strokeWidth: number) {
    if (this.gestureOnObject) return;
    this.getTool()?.onMouseMove(e, color, strokeWidth);
  }

  onMouseUp(e: fabric.IEvent<Event>, color: string, strokeWidth: number) {
    if (this.gestureOnObject) {
      this.gestureOnObject = false;
      return;
    }
    this.getTool()?.onMouseUp(e, color, strokeWidth);
  }

  // --- History Management (Undo / Redo) ---
  
  exportSession(): EditSession {
    return { frames: this.history.slice(), index: this.historyIndex, nextStep: this.step.next };
  }

  restoreSession(session: EditSession) {
    this.history = session.frames.slice();
    this.historyIndex = session.index;
    this.loadHistory(this.history[this.historyIndex], session.nextStep);
  }

  clearHistory() {
    this.crop = null;
    this.restartSteps();
    this.history = [];
    this.historyIndex = -1;
    this.notifyHistory();
  }

  private notifyHistory() {
    this.options.onStep?.(this.step.next);
    this.options.onSnapshot?.(this.history[this.historyIndex] ?? '', this.isHistoryProcessing);
    this.options.onHistoryChange?.(
      !this.isHistoryProcessing && this.historyIndex > 0,
      !this.isHistoryProcessing && this.historyIndex < this.history.length - 1,
    );
  }

  saveState() {
    if (this.isHistoryProcessing) return;
    
    // "data" lleva la marca de los pixelados: tiene que sobrevivir a deshacer y rehacer.
    // Fabric redondea la escala al serializar. Conservar el fondo original evita
    // franjas transparentes al restaurar y duplicar el PNG por cada anotación.
    const { objects } = this.canvas.toJSON(["data", "objectCaching"]);
    const json = JSON.stringify({ objects, crop: this.crop, next: this.step.next });
    
    if (this.historyIndex < this.history.length - 1) {
      // Discard future history when a new action is performed
      this.history = this.history.slice(0, this.historyIndex + 1);
    }

    this.history.push(json);
    if (this.history.length > ToolManager.MAX_UNDO + 1) this.history.shift();
    this.historyIndex = this.history.length - 1;
    this.notifyHistory();
  }

  undo() {
    if (!this.isHistoryProcessing && this.historyIndex > 0) {
      this.historyIndex--;
      this.loadHistory(this.history[this.historyIndex]);
    }
  }

  redo() {
    if (!this.isHistoryProcessing && this.historyIndex < this.history.length - 1) {
      this.historyIndex++;
      this.loadHistory(this.history[this.historyIndex]);
    }
  }

  private loadHistory(json: string, nextStep?: number) {
    this.isHistoryProcessing = true;
    this.notifyHistory();
    const background = this.canvas.backgroundImage;
    const { objects, crop, next } = JSON.parse(json);
    this.canvas.loadFromJSON({ objects }, () => {
      this.canvas.backgroundImage = background;
      this.step.next = nextStep ?? next;
      if (JSON.stringify(this.crop) !== JSON.stringify(crop)) {
        this.crop = crop;
        this.options.onCrop?.(crop);
      }
      if (this.activeToolId === "step" || this.activeToolId === "redact") {
        this.getTool().activate("", 0);
      }
      this.canvas.renderAll();
      this.isHistoryProcessing = false;
      this.notifyPixelated();
      this.notifyHistory();
    });
  }

  dispose() {
      // Cleanup anything if needed
  }
}
