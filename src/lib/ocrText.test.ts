import { describe, it, expect } from "vitest";
import { readingOrder, readingRows, visibleLines, visibleRowCount } from "./ocrText";
import type { TextLine } from "@/types";

const l = (text: string, x: number, y: number, width: number, height: number): TextLine =>
  ({ text, x, y, width, height });

describe("visibleLines", () => {
  const pixelado = { x: 0.5, y: 0.25, width: 0.25, height: 0.25 };

  it("excluye la línea que roza el pixelado (comparte 0.001)", () => {
    const roza = l("secreto", 0.3, 0.3, 0.201, 0.05);
    expect(visibleLines([roza], [pixelado])).toEqual([]);
  });

  it("incluye la línea que solo toca el borde (intersección 0)", () => {
    const toca = l("visible", 0.25, 0.3, 0.25, 0.05);
    expect(visibleLines([toca], [pixelado])).toEqual([toca]);
  });

  it("excluye la línea entera aunque el pixelado tape solo una parte", () => {
    const parcial = l("12/11 $ 184.000", 0.25, 0.3, 0.5, 0.05);
    const libre = l("Total", 0.1, 0.8, 0.1, 0.05);
    expect(visibleLines([parcial, libre], [pixelado])).toEqual([libre]);
  });

  it("sin pixelados devuelve todas", () => {
    const v = [l("a", 0.1, 0.1, 0.1, 0.03)];
    expect(visibleLines(v, [])).toEqual(v);
  });
});

describe("readingOrder (espejo de reading_order en Rust)", () => {
  it("misma fila se une con tab", () => {
    const v = [l("Fecha", 0.1, 0.10, 0.1, 0.03), l("Importe", 0.6, 0.105, 0.1, 0.03)];
    expect(readingOrder(v)).toBe("Fecha\tImporte");
  });

  it("filas de arriba a abajo", () => {
    const v = [l("b", 0.1, 0.5, 0.1, 0.03), l("a", 0.1, 0.1, 0.1, 0.03)];
    expect(readingOrder(v)).toBe("a\nb");
  });

  it("solape menor al 50% es otra fila", () => {
    const v = [l("a", 0.1, 0.10, 0.1, 0.04), l("b", 0.5, 0.13, 0.1, 0.04)];
    expect(readingOrder(v)).toBe("a\nb");
  });

  it("tabla de dos columnas", () => {
    const v = [
      l("$ 1.240.500", 0.6, 0.31, 0.2, 0.03),
      l("12/11", 0.1, 0.10, 0.1, 0.03),
      l("14/11", 0.1, 0.30, 0.1, 0.03),
      l("$ 184.000", 0.6, 0.11, 0.2, 0.03),
    ];
    expect(readingOrder(v)).toBe("12/11\t$ 184.000\n14/11\t$ 1.240.500");
  });

  it("vacío", () => {
    expect(readingOrder([])).toBe("");
  });
});

describe("readingRows", () => {
  it("agrupa en filas de arriba a abajo y ordena cada fila de izquierda a derecha", () => {
    const der = l("der", 0.6, 0.1, 0.2, 0.05);
    const abajo = l("abajo", 0.1, 0.5, 0.2, 0.05);
    const izq = l("izq", 0.1, 0.11, 0.2, 0.05);
    expect(readingRows([abajo, der, izq]).map((row) => row.map((x) => x.text))).toEqual([["izq", "der"], ["abajo"]]);
  });
});

describe("visibleRowCount", () => {
  it("cuenta filas (como «Capturar texto»), no observaciones, y sin las pixeladas", () => {
    const nombre = l("Nombre", 0.1, 0.1, 0.2, 0.05);
    const total = l("Total", 0.6, 0.1, 0.2, 0.05);
    const juan = l("Juan", 0.1, 0.3, 0.2, 0.05);
    const secreto = l("Secreto", 0.1, 0.6, 0.2, 0.05);
    const pixelado = { x: 0.1, y: 0.6, width: 0.1, height: 0.05 };
    expect(visibleRowCount([nombre, total, juan, secreto], [pixelado])).toBe(2);
    expect(visibleRowCount([], [])).toBe(0);
    expect(visibleRowCount([secreto], [pixelado])).toBe(0);
  });
});
