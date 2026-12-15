import { usePrefs } from "@/store/preferences";
import { fabric } from "fabric";
import { BaseTool } from "./BaseTool";

export class PenTool extends BaseTool {
  activate(color: string, strokeWidth: number) {
    this.canvas.selection = false;
    this.canvas.forEachObject((obj) => {
      obj.selectable = false;
      obj.evented = false;
    });

    this.canvas.isDrawingMode = true;
    const brush = new fabric.PencilBrush(this.canvas);
    brush.color = color;
    brush.width = strokeWidth;
    this.canvas.freeDrawingBrush = brush;

    this.canvas.off("path:created");
    this.canvas.on("path:created", (e) => {
      // El trazo mantiene el grosor elegido aunque después se estire.
      const path = (e as unknown as { path?: fabric.Path }).path;
      path?.set({ strokeUniform: true });
      if (path && usePrefs.getState().outlines.pen) {
        const border = new fabric.Path(path.path!, {
          fill: "",
          stroke: "white",
          strokeWidth: strokeWidth + 3.5,
          strokeLineCap: "round",
          strokeLineJoin: "round",
          strokeUniform: true,
        });
        border.setPositionByOrigin(path.getCenterPoint(), "center", "center");
        this.canvas.remove(path);
        this.canvas.add(new fabric.Group([border, path]));
        this.canvas.requestRenderAll();
      }
      this.onSaveState();
    });
  }

  deactivate() {
    this.canvas.isDrawingMode = false;
    this.canvas.off("path:created");
  }

  // onMouseDown, etc are handled internally by fabric's freespecial brush when DrawingMode is true
}
