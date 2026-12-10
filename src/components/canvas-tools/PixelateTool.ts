import { fabric } from "fabric";
import { BaseTool } from "./BaseTool";

export class PixelateTool extends BaseTool {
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

  onMouseMove(e: fabric.IEvent<Event>) {
    if (!this.active) return;
    const p = this.canvas.getPointer(e.e as MouseEvent);
    
    if (this.preview) this.canvas.remove(this.preview);

    this.preview = this.buildPixelatePreview(this.startX, this.startY, p.x, p.y);
    this.canvas.add(this.preview);
    this.canvas.renderAll();
  }

  onMouseUp(e: fabric.IEvent<Event>) {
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

    this.applyPixelation(this.startX, this.startY, p.x, p.y);
  }

  private buildPixelatePreview(x1: number, y1: number, x2: number, y2: number): fabric.Rect {
    return new fabric.Rect({
      left: Math.min(x1, x2), top: Math.min(y1, y2),
      width: Math.abs(x2 - x1), height: Math.abs(y2 - y1),
      fill: "rgba(0,0,0,0.08)", stroke: "#555", strokeWidth: 1.5, strokeDashArray: [5, 4],
      selectable: false, evented: false, objectCaching: false,
    });
  }

  private applyPixelation(x1: number, y1: number, x2: number, y2: number) {
    const left = Math.round(Math.min(x1, x2));
    const top = Math.round(Math.min(y1, y2));
    const width = Math.round(Math.abs(x2 - x1));
    const height = Math.round(Math.abs(y2 - y1));

    if (width < 6 || height < 6) return;

    const fullDataUrl = this.canvas.toDataURL({ format: "png" });

    const img = new Image();
    img.onload = () => {
      const offscreen = document.createElement("canvas");
      offscreen.width = width;
      offscreen.height = height;
      const ctx = offscreen.getContext("2d")!;
      ctx.drawImage(img, -left, -top);

      const blockSize = Math.max(6, Math.round(Math.min(width, height) / 16));
      const imageData = ctx.getImageData(0, 0, width, height);
      const d = imageData.data;

      for (let by = 0; by < height; by += blockSize) {
        for (let bx = 0; bx < width; bx += blockSize) {
          const cx = Math.min(bx + Math.floor(blockSize / 2), width - 1);
          const cy = Math.min(by + Math.floor(blockSize / 2), height - 1);
          const idx = (cy * width + cx) * 4;
          const r = d[idx], g = d[idx + 1], b = d[idx + 2], a = d[idx + 3];

          for (let fy = by; fy < Math.min(by + blockSize, height); fy++) {
            for (let fx = bx; fx < Math.min(bx + blockSize, width); fx++) {
              const fi = (fy * width + fx) * 4;
              d[fi] = r; d[fi + 1] = g; d[fi + 2] = b; d[fi + 3] = a;
            }
          }
        }
      }

      ctx.putImageData(imageData, 0, 0);

      fabric.Image.fromURL(offscreen.toDataURL(), (fabricImg) => {
        // La marca identifica el área pixelada: su texto no se copia nunca.
        fabricImg.set({ left, top, selectable: true, evented: true, objectCaching: false, data: { kind: "pixelate" } });
        this.canvas.add(fabricImg);
        this.onSaveState();
        this.canvas.renderAll();
      });
    };
    img.src = fullDataUrl;
  }
}
