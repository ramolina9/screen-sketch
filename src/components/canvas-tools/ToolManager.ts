import { fabric } from "fabric";
import { NormRect, Tool } from "../../types";
import { BaseTool } from "./BaseTool";
import { ArrowTool } from "./ArrowTool";
import { RectTool } from "./RectTool";
import { HighlightTool } from "./HighlightTool";
import { PixelateTool } from "./PixelateTool";
import { TextTool } from "./TextTool";
import { PenTool } from "./PenTool";
import { SelectTool } from "./SelectTool";

export interface ToolManagerOptions {
  /** Se llama con las áreas pixeladas (normalizadas al lienzo) cada vez que pueden haber cambiado. */
  onPixelatedChange?: (rects: NormRect[]) => void;
}

export class ToolManager {
  private tools: Record<string, BaseTool>;
  private activeToolId: Tool = "arrow";
  private history: string[] = [];
  private historyIndex: number = -1;
  private isHistoryProcessing: boolean = false;

  constructor(private canvas: fabric.Canvas, private options: ToolManagerOptions = {}) {
    this.tools = {
      arrow: new ArrowTool(canvas, () => this.saveState()),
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
    this.activeToolId = toolId;
    
    // Reset defaults before activating next
    this.canvas.isDrawingMode = false;
    this.canvas.selection = false;
    
    if (this.tools[this.activeToolId]) {
      this.tools[this.activeToolId].activate(color, strokeWidth);
    }
    
    this.canvas.renderAll();
  }

  /** Avisa las áreas de los pixelados (marcados `data.kind === "pixelate"`), normalizadas al lienzo. */
  private notifyPixelated() {
    const notify = this.options.onPixelatedChange;
    if (!notify) return;
    const cw = this.canvas.getWidth();
    const ch = this.canvas.getHeight();
    if (!cw || !ch) return notify([]);
    const rects = this.canvas
      .getObjects()
      .filter((o) => (o.data as { kind?: string } | undefined)?.kind === "pixelate")
      .map((o) => {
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
    this.gestureOnObject = Boolean(e.target);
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
  
  clearHistory() {
    this.history = [];
    this.historyIndex = -1;
    this.saveState(); // initial empty/bg state
  }

  saveState() {
    if (this.isHistoryProcessing) return;
    
    // "data" lleva la marca de los pixelados: tiene que sobrevivir a deshacer y rehacer.
    const json = JSON.stringify(this.canvas.toJSON(["data"]));
    
    if (this.historyIndex < this.history.length - 1) {
      // Discard future history when a new action is performed
      this.history = this.history.slice(0, this.historyIndex + 1);
    }

    this.history.push(json);
    this.historyIndex++;
  }

  undo() {
    if (this.historyIndex > 0) {
      this.historyIndex--;
      this.loadHistory(this.history[this.historyIndex]);
    }
  }

  redo() {
    if (this.historyIndex < this.history.length - 1) {
      this.historyIndex++;
      this.loadHistory(this.history[this.historyIndex]);
    }
  }

  private loadHistory(json: string) {
    this.isHistoryProcessing = true;
    this.canvas.loadFromJSON(json, () => {
      this.canvas.renderAll();
      this.isHistoryProcessing = false;
      this.notifyPixelated();
    });
  }

  dispose() {
      // Cleanup anything if needed
  }
}
