import type { NormRect } from "@/types";

/** Coordenadas enteras de la región dentro de la imagen original, en píxeles. */
export type CropBounds = { x: number; y: number; width: number; height: number };

export function cropBounds(parent: CropBounds, selection: NormRect): CropBounds {
  const x = Math.round(selection.x * parent.width);
  const y = Math.round(selection.y * parent.height);
  const right = Math.round((selection.x + selection.width) * parent.width);
  const bottom = Math.round((selection.y + selection.height) * parent.height);
  return { x: parent.x + x, y: parent.y + y, width: right - x, height: bottom - y };
}
