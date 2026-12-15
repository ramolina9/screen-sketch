import { usePrefs } from "@/store/preferences";
import { fabric } from "fabric";
import { contrastRatio } from "@/lib/contrast";
import { BaseTool } from "./BaseTool";

export class StepTool extends BaseTool {
  next = 1;

  onMouseDown(e: fabric.IEvent<Event>, color: string) {
    const { x, y } = this.canvas.getPointer(e.e as MouseEvent);
    const label = String(this.next);
    const ink = contrastRatio("#222222", color) >= 4.5 ? "#222222" : "#FFFFFF";
    const center = { originX: "center", originY: "center" };
    const outlined = usePrefs.getState().outlines.step;
    const badge = new fabric.Circle({
      ...center,
      radius: Math.max(16, label.length * 5 + 4),
      fill: color,
      stroke: outlined ? "#FFFFFF" : undefined,
      strokeWidth: outlined ? 2 : 0,
      shadow: new fabric.Shadow({ color: "rgba(0,0,0,.28)", blur: 4, offsetY: 1 }),
    });
    const number = new fabric.Text(label, {
      ...center,
      fontFamily: "Arial",
      fontSize: 18,
      fontWeight: "bold",
      fill: ink,
    });
    const marker = new fabric.Group([badge, number], {
      ...center,
      left: x,
      top: y,
      selectable: false,
      evented: false,
      data: { kind: "step", number: this.next },
    });
    marker.scale(usePrefs.getState().stepSize);
    this.canvas.add(marker);
    this.next++;
    this.onSaveState();
    this.canvas.requestRenderAll();
  }
}
