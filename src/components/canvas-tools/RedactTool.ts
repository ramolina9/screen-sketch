import { fabric } from "fabric";
import { BaseTool } from "./BaseTool";

export class RedactTool extends BaseTool {
  private start?: { x: number; y: number };
  private mask?: fabric.Rect;

  onMouseDown(e: fabric.IEvent<Event>) {
    this.start = this.canvas.getPointer(e.e as MouseEvent);
  }

  onMouseMove(e: fabric.IEvent<Event>) {
    if (!this.start) return;
    const p = this.canvas.getPointer(e.e as MouseEvent);
    const left = Math.floor(Math.min(p.x, this.start.x));
    const top = Math.floor(Math.min(p.y, this.start.y));
    const width = Math.ceil(Math.max(p.x, this.start.x)) - left;
    const height = Math.ceil(Math.max(p.y, this.start.y)) - top;
    if (!this.mask && (width < 2 || height < 2)) return;
    if (!this.mask) {
      this.mask = new fabric.Rect({
        fill: "#000000", strokeWidth: 0, opacity: 1, objectCaching: false,
        lockRotation: true, selectable: false, evented: false, data: { kind: "redact" },
      });
      this.canvas.add(this.mask);
    }
    this.mask.set({ left, top, width, height }).setCoords();
    this.canvas.requestRenderAll();
  }

  onMouseUp(e: fabric.IEvent<Event>) {
    this.onMouseMove(e);
    this.deactivate();
  }

  deactivate() {
    this.start = undefined;
    if (!this.mask) return;
    this.mask = undefined;
    this.onSaveState();
    this.canvas.renderAll();
  }
}
