import { usePrefs } from "@/store/preferences";
import { fabric } from "fabric";
import { BaseTool } from "./BaseTool";

export class HighlightTool extends BaseTool {
  private active: boolean = false;
  private startX: number = 0;
  private startY: number = 0;
  private preview: fabric.Rect | null = null;

  onMouseDown(e: fabric.IEvent<Event>) {
    const p = this.canvas.getPointer(e.e as MouseEvent);
    this.startX = p.x;
    this.startY = p.y;
    this.active = true;
  }

  onMouseMove(e: fabric.IEvent<Event>, color: string) {
    if (!this.active) return;
    const p = this.canvas.getPointer(e.e as MouseEvent);

    if (this.preview) this.canvas.remove(this.preview);

    this.preview = this.buildHighlight(this.startX, this.startY, p.x, p.y, color);
    this.canvas.add(this.preview);
    this.canvas.renderAll();
  }

  onMouseUp(e: fabric.IEvent<Event>, color: string) {
    if (!this.active) return;
    this.active = false;

    if (this.preview) {
      this.canvas.remove(this.preview);
      this.preview = null;
    }

    const p = this.canvas.getPointer(e.e as MouseEvent);
    if (Math.abs(p.x - this.startX) < 3 && Math.abs(p.y - this.startY) < 3) {
      this.canvas.renderAll();
      return;
    }

    const h = this.buildHighlight(this.startX, this.startY, p.x, p.y, color);
    h.set({ selectable: true, evented: true });

    this.canvas.add(h);
    this.onSaveState();
    this.canvas.renderAll();
  }

  private buildHighlight(x1: number, y1: number, x2: number, y2: number, color: string): fabric.Rect {
    const outlined = usePrefs.getState().outlines.highlight;
    const hex = color.replace("#", "");
    const r = parseInt(hex.slice(0, 2), 16),
      g = parseInt(hex.slice(2, 4), 16),
      b = parseInt(hex.slice(4, 6), 16);
    return new fabric.Rect({
      left: Math.min(x1, x2),
      top: Math.min(y1, y2),
      width: Math.abs(x2 - x1),
      height: Math.abs(y2 - y1),
      fill: `rgba(${r},${g},${b},0.38)`,
      stroke: outlined ? "white" : "transparent",
      strokeWidth: outlined ? 2 : 0,
      strokeUniform: true,
      selectable: false,
      evented: false,
      objectCaching: false,
    });
  }
}
