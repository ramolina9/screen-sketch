import { t } from "@/i18n";

export type ExtraActions = Record<
  "open" | "openProject" | "saveProject" | "ocr" | "window" | "scroll" | "jpeg" | "pdf",
  () => void
>;

export type Tool =
  | "select" // cursor / move objects
  | "arrow" // Skitch-style arrow with white border
  | "ellipse"
  | "rect" // stroked rectangle
  | "highlight" // semi-transparent fill
  | "text" // editable text annotation
  | "pen" // free-hand drawing
  | "step"
  | "crop"
  | "redact"
  | "pixelate"; // mosaic / censor area

export interface ToolDefinition {
  id: Tool;
  shortcut: string;
}

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  { id: "select", shortcut: "V" },
  { id: "arrow", shortcut: "A" },
  { id: "ellipse", shortcut: "E" },
  { id: "rect", shortcut: "R" },
  { id: "highlight", shortcut: "H" },
  { id: "text", shortcut: "T" },
  { id: "pen", shortcut: "P" },
  { id: "step", shortcut: "N" },
  { id: "pixelate", shortcut: "X" },
  { id: "redact", shortcut: "B" },
  { id: "crop", shortcut: "C" },
];

export type ColorKey = keyof ReturnType<typeof t>["colors"];

export const PALETTE_COLORS: { value: string; key: ColorKey }[] = [
  { value: "#F18E85", key: "coral" },
  { value: "#FFBB90", key: "peach" },
  { value: "#F3D47C", key: "butter" },
  { value: "#8BD3AE", key: "mint" },
  { value: "#87C9E4", key: "sky" },
  { value: "#E99DB6", key: "pink" },
  { value: "#648E89", key: "eucalyptus" },
  { value: "#F6E3C5", key: "cream" },
  { value: "#FFFFFF", key: "white" },
  { value: "#1C1C1E", key: "black" },
];

function swatches(values: string[]) {
  const names: ColorKey[] = [
    "red",
    "orange",
    "yellow",
    "green",
    "blue",
    "magenta",
    "teal",
    "gray",
    "white",
    "black",
  ];
  return names.map((key, i) => ({ key, value: values[i] }));
}

export const palettes = {
  pastel: PALETTE_COLORS,
  vivid: swatches([
    "#F52243",
    "#FF6400",
    "#FFCC00",
    "#00BA55",
    "#0084FF",
    "#E60086",
    "#00BDB4",
    "#596878",
    "#FFFFFF",
    "#111111",
  ]),
  classic: swatches([
    "#FF0000",
    "#FF9900",
    "#FFFF00",
    "#008000",
    "#0000FF",
    "#FF00FF",
    "#008080",
    "#808080",
    "#FFFFFF",
    "#000000",
  ]),
};
export type Palette = keyof typeof palettes;

/** Etiqueta de la herramienta en el idioma activo. */
export const toolLabel = (tool: Tool): string => t().tools[tool];

/** Pista de la herramienta en el idioma activo. */
export const toolHint = (tool: Tool): string => t().toolHints[tool];

/** Nombre del color de la paleta (por su valor) en el idioma activo. */
export function colorName(value: string): string {
  const c = Object.values(palettes)
    .flat()
    .find((p) => p.value === value);
  return c ? t().colors[c.key] : value;
}

export const STROKE_WIDTHS = [2, 3.5, 6, 10] as const;

export function toolOptions(tool: Tool): { color: boolean; stroke: boolean } {
  switch (tool) {
    case "arrow":
    case "ellipse":
    case "rect":
    case "pen":
      return { color: true, stroke: true };
    case "step":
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
