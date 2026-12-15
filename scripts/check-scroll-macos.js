import { decode, stitch, surface } from "../src/lib/stitch";

async function check(scale, offset, mode) {
  const width = 780 * scale,
    height = 540 * scale;
  const offsets = offset.map((n) => n * scale);
  const source = surface(width, height + offsets.at(-1));
  source.scale(scale, scale);
  source.font = "18px Menlo";
  for (let n = 0; n * 36 < source.canvas.height / scale; n++) {
    const y = n * 36;
    source.fillStyle = n % 2 ? "#ffffff" : "#e0f3ef";
    source.fillRect(0, y, 780, 36);
    source.fillStyle = "#354440";
    if (mode === "blank") continue;
    const label =
      mode === "repeat"
        ? "Item 1"
        : "Item " +
          String(n).padStart(3, "0") +
          "      Ref " +
          (n * n * 31 + 1037) +
          "        " +
          (n * 2.46).toFixed(2);
    source.fillText(label, 20, y + 24);
  }
  const part = surface(width, height);
  const frames = offsets.map((y) => {
    part.drawImage(source.canvas, 0, -y);
    return part.canvas.toDataURL().split(",")[1];
  });
  let result;
  try {
    result = await stitch(frames);
  } catch (err) {
    if (mode !== "rows" && ["empty", "overlap"].includes(err.message)) return;
    throw Error(mode + " @" + scale + "x " + err.message);
  }
  if (mode !== "rows") throw Error("accepted " + mode);
  const img = await decode(result);
  if (img.width !== width || img.height !== source.canvas.height)
    throw Error("wrong size " + img.width + "x" + img.height);
  const output = surface(width, img.height);
  output.drawImage(img, 0, 0);
  const actual = output.getImageData(0, 0, width, img.height).data;
  const expected = source.getImageData(0, 0, width, img.height).data;
  if (actual.some((v, i) => v !== expected[i])) throw Error("pixel mismatch at " + scale + "x");
  return img.width + "x" + img.height;
}
async function run() {
  const results = [];
  for (const scale of [1, 2]) {
    results.push(await check(scale, [0, 0, 137, 370, 370, 540, 775, 941, 1111, 1350], "rows"));
    await check(scale, [0, 161], "repeat");
    await check(scale, [0, 180], "blank");
    await check(scale, [0, 510], "gap");
  }
  return "PASS WebKit exact pixels " + results.join(", ") + ", repeated/blank/gap rejected";
}
run()
  .then((s) => window.webkit.messageHandlers.result.postMessage(s))
  .catch((e) => window.webkit.messageHandlers.result.postMessage(String(e)));
