const stride = 64;

// Compare narrow luminance strips at original vertical resolution. Ignore the
// edges (scrollbars). Score once per candidate, then verify the entire overlap.
export function displacement(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length || a.length % stride) throw Error("size");
  const h = a.length / stride;
  const score = (shift: number, step: number) => {
    let delta = 0,
      count = 0,
      signal = 0;
    for (let y = 1; y < h - shift; y += step) {
      for (let x = 2; x < stride - 2; x++) {
        const i = y * stride + x,
          j = i + shift * stride;
        delta += Math.abs(a[j] - b[i]);
        signal += Math.abs(a[j] - a[j - stride]) + Math.abs(b[i] - b[i - stride]);
        count++;
      }
    }
    return delta / Math.max(0.5 * count, signal);
  };
  if (score(0, 1) < 0.018) return 0;
  const candidates = [];
  for (let dy = 1; dy <= h * 0.75; dy++)
    candidates.push({ dy, error: score(dy, Math.max(1, Math.floor((h - dy) / 180))) });
  const best = candidates
    .sort((a, b) => a.error - b.error)
    .slice(0, 10)
    .map((c) => ({ dy: c.dy, error: score(c.dy, 1) }))
    .sort((a, b) => a.error - b.error);
  // A fast jump in a table can align gridlines while skipping whole rows.
  // Reject weak matches even if the second-best candidate scores much worse.
  if (
    !best.length ||
    best[0].error > 0.10 ||
    best.some((c) => Math.abs(c.dy - best[0].dy) > 2 && c.error < best[0].error + 0.012)
  )
    throw Error("overlap");
  return best[0].dy;
}

export async function decode(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}
export function surface(width: number, height: number) {
  if (width * height > 32_000_000 || height > 16384 || !width || !height) throw Error("size");
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d")!;
}
export async function stitch(frames: string[]) {
  const load = (i: number) => decode("data:image/png;base64," + frames[i]);
  const { width, height } = await load(0);
  const sample = surface(stride, height);
  let last: Uint8Array | undefined,
    total = 0;
  const parts = [];
  for (let i = 0; i < frames.length; i++) {
    const img = await load(i);
    if (img.width !== width || img.height !== height) throw Error("size");
    sample.drawImage(img, 0, 0, stride, height);
    const rgba = sample.getImageData(0, 0, stride, height).data;
    const rows = new Uint8Array(stride * height);
    for (let j = 0; j < rows.length; j++) rows[j] = (rgba[4 * j] + 2 * rgba[4 * j + 1] + rgba[4 * j + 2]) / 4;
    const dy = last ? displacement(last, rows) : height;
    if (!dy) continue;
    parts.push({ i, dy, y: total });
    total += dy;
    last = rows;
  }
  if (parts.length < 2) throw Error("empty");
  const ctx = surface(width, total);
  for (const { i, dy, y } of parts) ctx.drawImage(await load(i), 0, height - dy, width, dy, 0, y, width, dy);
  const result = ctx.canvas.toDataURL();
  if (result === "data:,") throw Error("size");
  return result;
}
