import { describe, it, expect } from "vitest";
import { layoutLine } from "./textLayout";

describe("layoutLine", () => {
  it("pasa la línea normalizada a px de la caja, con fuente al 85% del alto", () => {
    const line = { text: "Hola", x: 0.1, y: 0.2, width: 0.5, height: 0.05 };
    const r = layoutLine(line, { width: 1000, height: 600 });
    expect(r.left).toBeCloseTo(100);
    expect(r.top).toBeCloseTo(120);
    expect(r.width).toBeCloseTo(500);
    expect(r.height).toBeCloseTo(30);
    expect(r.fontSize).toBeCloseTo(25.5);
  });
});
