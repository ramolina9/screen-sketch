
import { BaseTool } from "./BaseTool";

export class SelectTool extends BaseTool {
  activate() {
    this.canvas.isDrawingMode = false;
    this.canvas.selection = true;
    this.canvas.forEachObject((obj) => {
      obj.selectable = true;
      obj.evented = true;
    });
  }

  deactivate() {
    this.canvas.selection = false;
  }
}
