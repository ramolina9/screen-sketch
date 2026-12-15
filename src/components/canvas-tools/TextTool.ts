import { usePrefs } from "@/store/preferences";
import { fabric } from "fabric";
import { BaseTool } from "./BaseTool";

export class TextTool extends BaseTool {
  onMouseDown(e: fabric.IEvent<Event>, color: string) {
    const p = this.canvas.getPointer(e.e as MouseEvent);

    const outlined = usePrefs.getState().outlines.text;
    const itext = new fabric.IText("", {
      left: p.x,
      top: p.y,
      fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif",
      fontSize: 22,
      fontWeight: "bold",
      fill: color,
      paintFirst: "stroke",
      stroke: outlined ? "white" : undefined,
      strokeWidth: outlined ? 3 : 0,
      strokeLineJoin: "round",
      selectable: true,
      evented: true,
    });

    this.canvas.add(itext);
    this.canvas.setActiveObject(itext);
    itext.enterEditing();
    this.onSaveState();
  }
}
