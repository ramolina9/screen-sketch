import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { usePrefs, update } from "@/store/preferences";
import type { CaptureRecord } from "@/store/captureHistory";
import { decode } from "./stitch";

export function destination(name: string) {
  const { remember, folder } = usePrefs.getState();
  return (remember && folder ? folder : "~/Desktop") + "/" + name;
}
export function rememberFolder(path: string) {
  if (usePrefs.getState().remember) update({ folder: path.slice(0, path.lastIndexOf("/")) });
}
export async function writeText(name: string, ext: string, content: string) {
  const path = await save({
    defaultPath: destination(name + "." + ext),
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
  });
  if (!path) return;
  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.readAsDataURL(new Blob([content]));
  });
  await invoke("save_image", { path, base64Data });
  rememberFolder(path);
  return path;
}
export function project(record: CaptureRecord) {
  const { imageData, scale, edits, capturedAt } = record;
  const data = JSON.stringify({ version: 1, imageData, scale, edits, capturedAt });
  if (new Blob([data]).size > 128 * 1024 * 1024) throw Error("size");
  return data;
}

function png(src: unknown) {
  return typeof src === "string" && /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(src);
}
function validObject(obj: Record<string, unknown>, depth = 0): boolean {
  if (
    !obj ||
    typeof obj.type !== "string" ||
    depth > 3 ||
    !["group", "path", "rect", "circle", "text", "i-text", "image", "ellipse"].includes(String(obj.type))
  )
    return false;
  for (const [k, v] of Object.entries(obj)) {
    if (
      [
        "__proto__",
        "constructor",
        "prototype",
        "clipPath",
        "clipTo",
        "resizeFilter",
        "group",
        "canvas",
        "source",
      ].includes(k) &&
      v != null
    )
      return false;
    if (typeof v === "number" && (!Number.isFinite(v) || Math.abs(v) > 1e6)) return false;
    if (
      typeof v === "object" &&
      v != null &&
      !["path", "objects", "shadow", "data", "styles", "filters", "strokeDashArray"].includes(k)
    )
      return false;
  }
  if (obj.type === "image" && (!png(obj.src) || !Array.isArray(obj.filters) || obj.filters.length))
    return false;
  if (
    obj.type === "group" &&
    (!Array.isArray(obj.objects) || !obj.objects.every((o) => validObject(o, depth + 1)))
  )
    return false;
  if (obj.type === "path" && !Array.isArray(obj.path)) return false;
  return true;
}
export async function parseProject(raw: string): Promise<CaptureRecord> {
  const { version, imageData, scale, edits, capturedAt } = JSON.parse(raw, (k, v) => {
    if (
      ["__proto__", "constructor", "prototype", "source", "clipPath", "resizeFilter"].includes(k) &&
      v != null
    )
      throw Error("field");
    return v;
  });
  if (
    version !== 1 ||
    !png(imageData) ||
    !Number.isFinite(scale) ||
    scale <= 0 ||
    scale > 8 ||
    !Number.isFinite(new Date(capturedAt).getTime()) ||
    !Array.isArray(edits.frames) ||
    edits.frames.length > 200 ||
    !Number.isInteger(edits.index) ||
    !edits.frames[edits.index] ||
    !Number.isSafeInteger(edits.nextStep) ||
    edits.nextStep < 1
  )
    throw Error("project");
  const { width, height } = await decode(imageData);
  if (width * height > 64_000_000 || width * height * scale * scale > 32_000_000) throw Error("size");
  for (const frame of edits.frames) {
    const { objects, crop, next } = JSON.parse(frame, (k, v) => {
      if (
        ["__proto__", "constructor", "prototype", "source", "clipPath", "resizeFilter"].includes(k) &&
        v != null
      )
        throw Error("field");
      return v;
    });
    if (
      !Array.isArray(objects) ||
      !objects.every((o) => validObject(o)) ||
      !Number.isSafeInteger(next) ||
      next < 1
    )
      throw Error("objects");
    if (
      crop !== null &&
      (![crop.x, crop.y, crop.width, crop.height].every(Number.isInteger) ||
        crop.x < 0 ||
        crop.y < 0 ||
        crop.width <= 0 ||
        crop.height <= 0 ||
        crop.x + crop.width > width ||
        crop.y + crop.height > height)
    )
      throw Error("crop");
  }
  return {
    id: crypto.randomUUID(),
    imageData,
    scale,
    edits,
    capturedAt,
    width,
    height,
    preview: "",
    savedSnapshot: edits.frames[edits.index],
  };
}
