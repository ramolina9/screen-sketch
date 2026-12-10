import { fabric } from "fabric";

export abstract class BaseTool {
  constructor(protected canvas: fabric.Canvas, protected onSaveState: () => void) {}

  activate(_color: string, _strokeWidth: number): void {
      this.canvas.selection = false;
      this.canvas.isDrawingMode = false;
      this.canvas.forEachObject((obj) => {
          obj.selectable = false;
          obj.evented = false;
      });
  }
  
  deactivate(): void {
      // Cleanup anything if needed
  }

  onMouseDown(_e: fabric.IEvent<Event>, _color: string, _strokeWidth: number): void {}
  onMouseMove(_e: fabric.IEvent<Event>, _color: string, _strokeWidth: number): void {}
  onMouseUp(_e: fabric.IEvent<Event>, _color: string, _strokeWidth: number): void {}
}
