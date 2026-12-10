import type { NormRect, TextLine } from "@/types";

/** Área de la intersección de dos rects (0 si solo se tocan o no se cruzan). */
function overlapArea(a: NormRect, b: NormRect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Las líneas que no caen sobre un área pixelada: la que la cruza (área > 0) se excluye entera. */
export function visibleLines(lines: TextLine[], pixelated: NormRect[]): TextLine[] {
  return lines.filter((line) => pixelated.every((r) => overlapArea(line, r) === 0));
}

/**
 * Filas en orden de lectura (espejo de `reading_order` en src-tauri/src/ocr.rs): filas de arriba
 * a abajo, cada una ordenada de izquierda a derecha. Dos líneas son de la misma fila si su solape
 * vertical supera el 50% de la altura de la menor; el rango vertical de la fila crece a medida que
 * se le suman líneas.
 */
export function readingRows(lines: TextLine[]): TextLine[][] {
  const sorted = [...lines].sort((a, b) => a.y - b.y);
  const rows: { members: TextLine[]; top: number; bottom: number }[] = [];

  for (const line of sorted) {
    const top = line.y;
    const bottom = line.y + line.height;
    const row = rows.at(-1);
    if (row) {
      const overlap = Math.min(bottom, row.bottom) - Math.max(top, row.top);
      const minHeight = Math.min(line.height, row.bottom - row.top);
      if (overlap > 0.5 * minHeight) {
        row.members.push(line);
        row.top = Math.min(row.top, top);
        row.bottom = Math.max(row.bottom, bottom);
        continue;
      }
    }
    rows.push({ members: [line], top, bottom });
  }

  return rows.map((row) => [...row.members].sort((a, b) => a.x - b.x));
}

/** Une las líneas en orden de lectura: dentro de la fila separadas por `\t`, filas por `\n`. */
export function readingOrder(lines: TextLine[]): string {
  return readingRows(lines)
    .map((row) => row.map((l) => l.text).join("\t"))
    .join("\n");
}

/**
 * Cuántas filas de texto visible hay (sin las pixeladas). Cuenta filas y no observaciones de
 * Vision, igual que `lines_count` de «Capturar texto»: es lo que se ve como «líneas» al pegar.
 */
export function visibleRowCount(lines: TextLine[], pixelated: NormRect[]): number {
  return readingRows(visibleLines(lines, pixelated)).length;
}
