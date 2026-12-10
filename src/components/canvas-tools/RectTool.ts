import { fabric } from "fabric";
import { BaseTool } from "./BaseTool";

export class RectTool extends BaseTool {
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

  onMouseMove(e: fabric.IEvent<Event>, color: string, strokeWidth: number) {
    if (!this.active) return;
    const p = this.canvas.getPointer(e.e as MouseEvent);
    
    if (this.preview) this.canvas.remove(this.preview);

    this.preview = this.buildRect(this.startX, this.startY, p.x, p.y, color, strokeWidth);
    this.canvas.add(this.preview);
    this.canvas.renderAll();
  }

  onMouseUp(e: fabric.IEvent<Event>, color: string, strokeWidth: number) {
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

    const r = this.buildRect(this.startX, this.startY, p.x, p.y, color, strokeWidth);
    r.set({ selectable: true, evented: true });
    
    this.canvas.add(r);
    this.onSaveState();
    this.canvas.renderAll();
  }

  private buildRect(x1: number, y1: number, x2: number, y2: number, color: string, sw: number): fabric.Rect {
    return new fabric.Rect({
      left: Math.min(x1, x2), top: Math.min(y1, y2),
      width: Math.abs(x2 - x1), height: Math.abs(y2 - y1),
      fill: "transparent", stroke: color, strokeWidth: sw, rx: 3, ry: 3, strokeLineJoin: "round", strokeUniform: true,
      selectable: false, evented: false, objectCaching: false,
      shadow: new fabric.Shadow({ color: "rgba(255,255,255,0.9)", blur: 2, offsetX: 0, offsetY: 0 }),
    });
  }
}
