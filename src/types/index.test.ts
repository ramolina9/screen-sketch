import { describe, it, expect } from "vitest";
import { useLocaleStore } from "@/i18n";
import { toolOptions, toolHint, toolLabel, colorName, TOOL_DEFINITIONS, PALETTE_COLORS } from "@/types";

describe("toolOptions", () => {
  it("define color y grosor por herramienta", () => {
    expect(toolOptions("arrow")).toEqual({ color: true, stroke: true });
    expect(toolOptions("rect")).toEqual({ color: true, stroke: true });
    expect(toolOptions("pen")).toEqual({ color: true, stroke: true });
    expect(toolOptions("highlight")).toEqual({ color: true, stroke: false });
    expect(toolOptions("text")).toEqual({ color: true, stroke: false });
    expect(toolOptions("select")).toEqual({ color: false, stroke: false });
    expect(toolOptions("pixelate")).toEqual({ color: false, stroke: false });
  });
});

describe("textos de herramientas y colores", () => {
  it("hay etiqueta y pista no vacías por herramienta y nombre por color", () => {
    for (const d of TOOL_DEFINITIONS) {
      expect(toolLabel(d.id)).toMatch(/\S/);
      expect(toolHint(d.id)).toMatch(/\S/);
    }
    for (const c of PALETTE_COLORS) expect(colorName(c.value)).toMatch(/\S/);
  });
  it("sigue el idioma activo", () => {
    expect(toolHint("select")).toBe("Haz clic para seleccionar · Arrastra para mover · Supr para eliminar");
    expect(colorName("#FFBB90")).toBe("Durazno");
    useLocaleStore.getState().setPreference("en");
    expect(toolLabel("arrow")).toBe("Arrow");
    expect(colorName("#FFBB90")).toBe("Peach");
    useLocaleStore.getState().setPreference("pt");
    expect(toolLabel("pen")).toBe("Caneta");
  });
});
