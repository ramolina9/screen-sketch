import { describe, it, expect } from "vitest";
import { formatCaptureTitle, suggestedFileName } from "@/lib/captureTitle";

describe("formatCaptureTitle", () => {
  it("es: día sin cero, mes abreviado y hora 24 h", () => {
    expect(formatCaptureTitle(new Date(2026, 11, 9, 21, 40), "es")).toBe("Captura 9 dic, 21:40");
    expect(formatCaptureTitle(new Date(2026, 0, 3, 7, 5), "es")).toBe("Captura 3 ene, 07:05");
  });
  it("es/en/pt: prefijo y mes del idioma", () => {
    const d = new Date(2026, 11, 10, 10, 58);
    const es = formatCaptureTitle(d, "es");
    expect(es).toMatch(/^Captura/);
    expect(es).toContain("10");
    expect(es).toContain("dic");
    expect(es).toContain("10:58");
    const en = formatCaptureTitle(d, "en");
    expect(en).toMatch(/^Capture /);
    expect(en).toContain("Dec");
    expect(en).toContain("10:58");
    const pt = formatCaptureTitle(d, "pt");
    expect(pt).toMatch(/^Captura/);
    expect(pt).toContain("dez");
    expect(pt).toContain("10:58");
  });
  it("medianoche usa 00, no 24", () => {
    expect(formatCaptureTitle(new Date(2026, 11, 10, 0, 5), "en")).toContain("00:05");
  });
});

describe("suggestedFileName", () => {
  it("usa la base del idioma", () => {
    expect(suggestedFileName("es", 123)).toBe("captura-123.png");
    expect(suggestedFileName("en", 123)).toBe("capture-123.png");
    expect(suggestedFileName("pt", 123)).toBe("captura-123.png");
  });
});
