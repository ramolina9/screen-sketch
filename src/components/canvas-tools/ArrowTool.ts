import { usePrefs } from "@/store/preferences";
import { fabric } from "fabric";
import { BaseTool } from "./BaseTool";

export class ArrowTool extends BaseTool {
  private active: boolean = false;
  private startX: number = 0;
  private startY: number = 0;
  private preview: fabric.Object[] | null = null;

  onMouseDown(e: fabric.IEvent<Event>) {
    const p = this.canvas.getPointer(e.e as MouseEvent);
    this.startX = p.x;
    this.startY = p.y;
    this.active = true;
  }

  onMouseMove(e: fabric.IEvent<Event>, color: string, strokeWidth: number) {
    if (!this.active) return;
    const p = this.canvas.getPointer(e.e as MouseEvent);

    if (this.preview) {
      this.preview.forEach((o) => this.canvas.remove(o));
    }

    this.preview = this.buildArrowObjects(this.startX, this.startY, p.x, p.y, color, strokeWidth, false);
    this.preview.forEach((o) => this.canvas.add(o));
    this.canvas.renderAll();
  }

  onMouseUp(e: fabric.IEvent<Event>, color: string, strokeWidth: number) {
    if (!this.active) return;
    this.active = false;

    if (this.preview) {
      this.preview.forEach((o) => this.canvas.remove(o));
      this.preview = null;
    }

    const p = this.canvas.getPointer(e.e as MouseEvent);

    if (Math.abs(p.x - this.startX) < 3 && Math.abs(p.y - this.startY) < 3) {
      this.canvas.renderAll();
      return;
    }

    const objs = this.buildArrowObjects(this.startX, this.startY, p.x, p.y, color, strokeWidth, false);
    const group = new fabric.Group(objs, { selectable: true, evented: true });

    this.canvas.add(group);
    this.onSaveState();
    this.canvas.renderAll();
  }

  private arrowPathString(x1: number, y1: number, x2: number, y2: number): string {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 2) return `M ${x1} ${y1} L ${x2} ${y2}`;

    const angle = Math.atan2(dy, dx);
    const headLen = Math.min(Math.max(len * 0.28, 14), 32);
    const spread = Math.PI / 6.5;

    const ax1 = x2 - headLen * Math.cos(angle - spread);
    const ay1 = y2 - headLen * Math.sin(angle - spread);
    const ax2 = x2 - headLen * Math.cos(angle + spread);
    const ay2 = y2 - headLen * Math.sin(angle + spread);

    return `M ${x1} ${y1} L ${x2} ${y2} M ${ax1} ${ay1} L ${x2} ${y2} L ${ax2} ${ay2}`;
  }

  private buildArrowObjects(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    sw: number,
    selectable: boolean,
  ): fabric.Path[] {
    const pathStr = this.arrowPathString(x1, y1, x2, y2);
    const base: fabric.IPathOptions = {
      selectable,
      evented: selectable,
      strokeLineCap: "round",
      strokeLineJoin: "round",
      fill: "",
      hasBorders: false,
      hasControls: false,
      objectCaching: false,
      strokeUniform: true,
    };
    return [
      ...(usePrefs.getState().outlines.arrow
        ? [new fabric.Path(pathStr, { ...base, stroke: "white", strokeWidth: sw + 3.5 })]
        : []),
      new fabric.Path(pathStr, { ...base, stroke: color, strokeWidth: sw }),
    ];
  }
}
