import { t } from "@/i18n";

export type Tool =
  | "select"   // cursor / move objects
  | "arrow"    // Skitch-style arrow with white border
  | "rect"     // stroked rectangle
  | "highlight" // semi-transparent fill
  | "text"     // editable text annotation
  | "pen"      // free-hand drawing
  | "pixelate"; // mosaic / censor area

export interface ToolDefinition {
  id: Tool;
  shortcut: string;
}

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  { id: "select",     shortcut: "V" },
  { id: "arrow",      shortcut: "A" },
  { id: "rect",       shortcut: "R" },
  { id: "highlight",  shortcut: "H" },
  { id: "text",       shortcut: "T" },
  { id: "pen",        shortcut: "P" },
  { id: "pixelate",   shortcut: "X" },
];

export type ColorKey = keyof ReturnType<typeof t>["colors"];

export const PALETTE_COLORS: { value: string; key: ColorKey }[] = [
  { value: "#FF3B30", key: "red" },
  { value: "#FF9500", key: "orange" },
  { value: "#FFD60A", key: "yellow" },
  { value: "#34C759", key: "green" },
  { value: "#007AFF", key: "blue" },
  { value: "#AF52DE", key: "purple" },
  { value: "#FFFFFF", key: "white" },
  { value: "#1C1C1E", key: "black" },
];

/** Etiqueta de la herramienta en el idioma activo. */
export const toolLabel = (tool: Tool): string => t().tools[tool];

/** Pista de la herramienta en el idioma activo. */
export const toolHint = (tool: Tool): string => t().toolHints[tool];

/** Nombre del color de la paleta (por su valor) en el idioma activo. */
export function colorName(value: string): string {
  const c = PALETTE_COLORS.find((p) => p.value === value);
  return c ? t().colors[c.key] : value;
}

export const STROKE_WIDTHS = [2, 3.5, 6, 10] as const;

export function toolOptions(tool: Tool): { color: boolean; stroke: boolean } {
  switch (tool) {
    case "arrow":
    case "rect":
    case "pen":
      return { color: true, stroke: true };
    case "highlight":
    case "text":
      return { color: true, stroke: false };
    default:
      return { color: false, stroke: false };
  }
}

/** Línea de texto reconocida en la imagen. Coordenadas normalizadas 0–1, origen arriba a la izquierda. */
export interface TextLine {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Rectángulo normalizado 0–1 respecto de la imagen, origen arriba a la izquierda. */
export type NormRect = { x: number; y: number; width: number; height: number };
