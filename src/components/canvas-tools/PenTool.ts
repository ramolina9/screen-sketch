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
    brush.shadow = new fabric.Shadow({
      color: "white", blur: 0,
      offsetX: 0, offsetY: 0,
      affectStroke: true,
    });
    this.canvas.freeDrawingBrush = brush;

    this.canvas.off("path:created");
    this.canvas.on("path:created", (e) => {
      // El trazo mantiene el grosor elegido aunque después se estire.
      (e as unknown as { path?: fabric.Path }).path?.set({ strokeUniform: true });
      this.onSaveState();
    });
  }

  deactivate() {
    this.canvas.isDrawingMode = false;
    this.canvas.off("path:created");
  }
  
  // onMouseDown, etc are handled internally by fabric's freespecial brush when DrawingMode is true
}
