import type { TextLine } from "@/types";

export interface LineBox {
  left: number;
  top: number;
  width: number;
  height: number;
  fontSize: number;
}

/** Caja en px de una línea reconocida (normalizada 0–1) dentro de un lienzo de `box` px. */
export function layoutLine(line: TextLine, box: { width: number; height: number }): LineBox {
  const height = line.height * box.height;
  return {
    left: line.x * box.width,
    top: line.y * box.height,
    width: line.width * box.width,
    height,
    fontSize: height * 0.85,
  };
}
