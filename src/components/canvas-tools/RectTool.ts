import { usePrefs } from "@/store/preferences";
import { fabric } from "fabric";
import { BaseTool } from "./BaseTool";

export class RectTool extends BaseTool {
  constructor(
    canvas: fabric.Canvas,
    save: () => void,
    private ellipse = false,
  ) {
    super(canvas, save);
  }
  private active: boolean = false;
  private startX: number = 0;
  private startY: number = 0;
  private preview: fabric.Object | null = null;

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

    const r: fabric.Object = this.buildRect(this.startX, this.startY, p.x, p.y, color, strokeWidth);
    r.set({ selectable: true, evented: true });

    this.canvas.add(r);
    this.onSaveState();
    this.canvas.renderAll();
  }

  private buildRect(x1: number, y1: number, x2: number, y2: number, color: string, sw: number) {
    const options: fabric.IRectOptions = {
      left: Math.min(x1, x2),
      top: Math.min(y1, y2),
      width: Math.abs(x2 - x1),
      height: Math.abs(y2 - y1),
      fill: "transparent",
      stroke: color,
      strokeWidth: sw,
      rx: 3,
      ry: 3,
      strokeLineJoin: "round",
      strokeUniform: true,
      selectable: false,
      evented: false,
      objectCaching: false,
    };
    const shape = (opts: fabric.IRectOptions) =>
      this.ellipse
        ? new fabric.Ellipse({ ...opts, rx: Math.abs(x2 - x1) / 2, ry: Math.abs(y2 - y1) / 2 })
        : new fabric.Rect(opts);
    const line = shape(options);
    if (!usePrefs.getState().outlines[this.ellipse ? "ellipse" : "rect"]) return line;
    const border = shape({ ...options, stroke: "white", strokeWidth: sw + 3.5 });
    border.setPositionByOrigin(line.getCenterPoint(), "center", "center");
    return new fabric.Group([border, line], { evented: false, selectable: false, strokeUniform: true });
  }
}
