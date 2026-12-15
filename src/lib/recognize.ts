import { invoke } from "@tauri-apps/api/core";
import type { TextLine } from "@/types";
import { decode, surface } from "./stitch";

function read(base64Png: string) {
  return invoke<TextLine[]>("recognize_text", { base64Png });
}

// Keep small lettering legible in long captures. The PNG IHDR contains
// height at byte 20, so ordinary captures need no extra decode.
export async function recognize(src: string, signal?: AbortSignal) {
  const data = src.split(",")[1];
  if (!data.startsWith("iVBORw0KGgo") || data.length < 32) return read(data);
  const header = Uint8Array.from(atob(data.slice(0, 32)), (c) => c.charCodeAt(0));
  if (new DataView(header.buffer).getUint32(20) <= 3200) return read(data);
  const image = await decode(src);
  const lines: TextLine[] = [];
  const step = 2048,
    margin = 128;
  for (let y = 0; y < image.height; y += step) {
    if (signal?.aborted) throw Error("cancelled");
    const top = Math.max(0, y - margin);
    const height = Math.min(y + step + margin, image.height) - top;
    const ctx = surface(image.width, height);
    try {
      ctx.drawImage(image, 0, -top);
      const tile = await read(ctx.canvas.toDataURL().split(",")[1]);
      for (const line of tile) {
        const center = top + (line.y + line.height / 2) * height;
        if (center >= y && center < y + step)
          lines.push({
            ...line,
            y: (top + line.y * height) / image.height,
            height: (line.height * height) / image.height,
          });
      }
    } finally {
      ctx.canvas.width = 0;
    }
  }
  return lines;
}
