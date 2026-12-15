import { usePrefs } from "@/store/preferences";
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
      left: Math.min(x1, x2),
      top: Math.min(y1, y2),
      width: Math.abs(x2 - x1),
      height: Math.abs(y2 - y1),
      fill: "rgba(0,0,0,0.08)",
      stroke: "#555",
      strokeWidth: 1.5,
      strokeDashArray: [5, 4],
      selectable: false,
      evented: false,
      objectCaching: false,
    });
  }

  private applyPixelation(x1: number, y1: number, x2: number, y2: number) {
    // Fabric uses fitted coordinates, but the block setting is in exported pixels.
    const bg = this.canvas.backgroundImage as fabric.Image;
    const scale = bg?.scaleX || 1;
    const left = Math.max(0, Math.floor(Math.min(x1, x2) / scale));
    const top = Math.max(0, Math.floor(Math.min(y1, y2) / scale));
    const width = Math.min(bg?.width ?? this.canvas.getWidth(), Math.ceil(Math.max(x1, x2) / scale)) - left;
    const height = Math.min(bg?.height ?? this.canvas.getHeight(), Math.ceil(Math.max(y1, y2) / scale)) - top;
    if (width < 2 || height < 2) return;
    // A canvas truncates fractional dimensions. Compensate only for floating point underflow.
    const extent = (n: number) => (n * scale * (1 / scale) < n ? (n + 0.01) * scale : n * scale);
    const offscreen = this.canvas.toCanvasElement(1 / scale, {
      left: left * scale,
      top: top * scale,
      width: extent(width),
      height: extent(height),
    });
    const ctx = offscreen.getContext("2d")!;
    const pixels = ctx.getImageData(0, 0, width, height);
    mosaic(pixels, usePrefs.getState().block);
    ctx.putImageData(pixels, 0, 0);
    const patch = new fabric.Image(offscreen, {
      left: left * scale,
      top: top * scale,
      scaleX: scale,
      scaleY: scale,
      selectable: true,
      evented: true,
      objectCaching: false,
      data: { kind: "pixelate" },
    });
    this.canvas.add(patch);
    this.onSaveState();
    this.canvas.renderAll();
  }
}

// Composite translucent samples over white so the original cannot show through.
export function mosaic({ data, width, height }: ImageData, size: number) {
  for (let y = 0; y < height; y += size)
    for (let x = 0; x < width; x += size) {
      const right = Math.min(width, x + size),
        bottom = Math.min(height, y + size);
      const count = (right - x) * (bottom - y);
      let r = 0,
        g = 0,
        b = 0;
      for (let j = y; j < bottom; j++)
        for (let i = x; i < right; i++) {
          const k = 4 * (j * width + i),
            a = data[k + 3] / 255;
          r += data[k] * a + 255 - data[k + 3];
          g += data[k + 1] * a + 255 - data[k + 3];
          b += data[k + 2] * a + 255 - data[k + 3];
        }
      for (let j = y; j < bottom; j++)
        for (let i = x; i < right; i++) {
          const k = 4 * (j * width + i);
          data[k] = r / count;
          data[k + 1] = g / count;
          data[k + 2] = b / count;
          data[k + 3] = 255;
        }
    }
}
