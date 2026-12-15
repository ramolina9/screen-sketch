import { describe, expect, it } from "vitest";
import { cropBounds } from "./crop";

describe("cropBounds", () => {
  it("encadena recortes en píxeles de la imagen original", () => {
    const original = { x: 0, y: 0, width: 1600, height: 1000 };
    const half = cropBounds(original, { x: .25, y: .25, width: .5, height: .5 });
    expect(half).toEqual({ x: 400, y: 250, width: 800, height: 500 });
    expect(cropBounds(half, { x: .1, y: .1, width: .8, height: .8 }))
      .toEqual({ x: 480, y: 300, width: 640, height: 400 });
  });

  it("redondea ambos extremos sin agregar píxeles al borde derecho", () => {
    const bounds = cropBounds({ x: 0, y: 0, width: 101, height: 75 }, { x: .5, y: 0, width: .5, height: 1 });
    expect(bounds).toEqual({ x: 51, y: 0, width: 50, height: 75 });
  });
});
