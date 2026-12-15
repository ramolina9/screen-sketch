import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { TOOL_DEFINITIONS, type Palette, type Tool } from "@/types";

export const defaults = {
  ...(Object.fromEntries(TOOL_DEFINITIONS.map((t) => [t.id, t.shortcut])) as Record<Tool, string>),
  copy: "⌘C",
  copyAllText: "⌘⇧C",
  paste: "⌘V",
  save: "⌘S",
  undo: "⌘Z",
  redo: "⌘⇧Z",
  delete: "⌫",
  captureAreaGlobal: "⌃⇧C",
  captureTextGlobal: "⌃⇧T",
  open: "⌘O",
  duplicate: "⌘D",
  ocr: "⌘F",
  zoomIn: "⌘+",
  zoomOut: "⌘-",
  fit: "⌘0",
};
export type Keys = typeof defaults;
export type Action = keyof Keys;
export const actions = Object.keys(defaults) as Action[];

export function chord(e: KeyboardEvent) {
  let key = e.key.toUpperCase();
  if (e.altKey && /^Key[A-Z]$/.test(e.code)) key = e.code.slice(-1);
  if (key === "BACKSPACE" || key === "DELETE") key = "⌫";
  if (key === "=") key = "+";
  return (
    (e.ctrlKey ? "⌃" : "") +
    (e.altKey ? "⌥" : "") +
    (e.metaKey ? "⌘" : "") +
    (e.shiftKey && key !== "+" ? "⇧" : "") +
    key
  );
}

export function validChord(action: Action, key: string) {
  if (key.endsWith("⇧+")) return false;
  if (!/^⌃?⌥?⌘?⇧?[A-Z0-9⌫+-]$/.test(key) || /^⌘⇧?[QWHM]$/.test(key)) return false;
  if (action.endsWith("Global")) return /^(?:⌃[⌥⌘⇧]+|⌥⌘⇧?|⌘⇧)[A-Z0-9]$/.test(key);
  return key !== "⌫" || action === "delete";
}
export function syncKeys(keys: Keys) {
  return invoke("set_shortcuts", { area: keys.captureAreaGlobal, text: keys.captureTextGlobal });
}

export const blockSizes = [3, 4, 6, 8, 12, 16, 24, 36];
const defaultOutlines: Partial<Record<Tool, boolean>> = { arrow: true, step: true };
const initial = {
  palette: "pastel" as Palette,
  swatch: 0,
  outlines: defaultOutlines,
  keys: defaults,
  delay: "5",
  tool: "arrow" as Tool,
  quick: false,
  autoCopy: false,
  folder: "",
  remember: false,
  block: 6,
  start: 1,
  stepSize: 1,
};
const name = "screen-sketch.preferences.v1";
function read() {
  try {
    const p = JSON.parse(localStorage.getItem(name) || "{}");
    const keys = p.keys ? { ...defaults, ...p.keys } : defaults;
    return {
      ...initial,
      keys:
        keys &&
        actions.every((a) => typeof keys[a] === "string" && validChord(a, keys[a])) &&
        new Set(actions.map((a) => keys[a])).size === actions.length
          ? (keys as Keys)
          : defaults,
      delay: ["3", "5", "10"].includes(p.delay) ? String(p.delay) : initial.delay,
      tool: TOOL_DEFINITIONS.find((t) => t.id === p.tool)?.id ?? initial.tool,
      quick: p.quick === true,
      autoCopy: p.autoCopy === true,
      remember: p.remember === true,
      folder: typeof p.folder === "string" ? p.folder : "",
      palette: p.palette === "classic" || p.palette === "vivid" ? (p.palette as Palette) : initial.palette,
      swatch: Number.isInteger(p.swatch) && p.swatch >= 0 && p.swatch < 10 ? Number(p.swatch) : 0,
      outlines: Object.fromEntries(
        TOOL_DEFINITIONS.map(({ id }) => [
          id,
          typeof p.outlines?.[id] === "boolean" ? p.outlines[id] : !!defaultOutlines[id],
        ]),
      ),
      block: blockSizes.includes(p.block) ? Number(p.block) : initial.block,
      stepSize: [0.75, 1, 1.5, 2].includes(p.stepSize) ? Number(p.stepSize) : 1,
      start: Number.isInteger(p.start) && p.start > 0 && p.start <= 999 ? Number(p.start) : 1,
    };
  } catch {
    return initial;
  }
}
export const usePrefs = create<typeof initial>(() => read());
export function update(patch: Partial<typeof initial>) {
  const next = { ...usePrefs.getState(), ...patch };
  localStorage.setItem(name, JSON.stringify(next));
  usePrefs.setState(next);
}
export const useKeys = () => usePrefs((s) => s.keys);
