export type RGBA = [number, number, number, number];

export function parseColor(c: string): RGBA {
  const hex = c.trim().match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const m = c.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/);
  if (!m) throw new Error(`Color no soportado: ${c}`);
  return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
}

function luminance([r, g, b]: [number, number, number]): number {
  const [R, G, B] = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

/** Relación de contraste WCAG 2.x. Si `fg` es rgba se compone sobre `bg` (que debe ser opaco). */
export function contrastRatio(fg: string, bg: string): number {
  const [br, bgc, bb] = parseColor(bg);
  const [r, g, b, a] = parseColor(fg);
  const mix = (f: number, k: number) => f * a + k * (1 - a);
  const l1 = luminance([mix(r, br), mix(g, bgc), mix(b, bb)]);
  const l2 = luminance([br, bgc, bb]);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}
