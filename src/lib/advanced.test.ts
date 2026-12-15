import { describe, expect, it, vi } from "vitest";
import { displacement } from "./stitch";
import { table, formatTable } from "./table";
import { actions, chord, defaults, validChord } from "@/store/preferences";
import { parseProject, project } from "./files";
import type { CaptureRecord } from "@/store/captureHistory";

function frame(start: number) {
  return Uint8Array.from({ length: 64 * 500 }, (_, i) =>
    Math.floor((Math.sin((start + Math.floor(i / 64)) ** 2 + (i % 64)) * 0.5 + 0.5) * 255),
  );
}

describe("scroll", () => {
  it("skips duplicate frames and detects vertical displacement", () => {
    const a = frame(0);
    expect(displacement(a, a)).toBe(0);
    const b = frame(183);
    b[256] = 0;
    expect(displacement(a, b)).toBe(183);
  });
  it("joins mostly white pages even with one changed line", () => {
    const page = (n: number) =>
      Uint8Array.from({ length: 64 * 640 }, (_, i) => {
        const y = Math.floor(i / 64) + n,
          x = i % 64;
        return y % 32 < 14 && x < (((y / 32) | 0) % 9) + 24 && (x + y) % 5 ? 45 : 255;
      });
    const b = page(223);
    b.fill(255, 64 * 96, 64 * 98);
    expect(displacement(page(0), b)).toBe(223);
  });
  it("rejects mismatched sizes and unrelated content", () => {
    expect(() => displacement(frame(0), frame(0).slice(1))).toThrow();
    expect(() => displacement(frame(0), new Uint8Array(64 * 500))).toThrow();
  });
  it("refuses an ambiguous repeating pattern", () => {
    const pattern = (n: number) =>
      Uint8Array.from({ length: 64 * 500 }, (_, i) => ((Math.floor(i / 64) + n) % 10) * 20);
    expect(() => displacement(pattern(0), pattern(4))).toThrow();
  });
});

describe("tables", () => {
  it("keeps leading empty columns", () => {
    const cell = (text: string, x: number, y: number) => ({ text, x, y, width: 0.2, height: 0.1 });
    expect(table([cell("B", 0.6, 0), cell("A", 0, 0), cell("C", 0.6, 0.3)])).toEqual([
      ["A", "B"],
      ["", "C"],
    ]);
  });
  it("escapes CSV, tabs and Markdown", () => {
    expect(formatTable([['a,"b"', "-1"]], "csv")).toBe('"a,""b""","-1"');
    expect(formatTable([["=SUM(A1)", "a\tb"]], "tsv")).toBe("'=SUM(A1)\ta b");
    expect(formatTable([["a|b"], ["c"]], "md")).toBe("| a\\|b |\n| --- |\n| c |");
  });
});

describe("bindings", () => {
  it("ships distinct valid shortcuts", () => {
    expect(new Set(Object.values(defaults)).size).toBe(actions.length);
    for (const a of actions) expect(validChord(a, defaults[a])).toBe(true);
  });
  it("distinguishes control and command", () => {
    expect(chord(new KeyboardEvent("keydown", { key: "c", ctrlKey: true, shiftKey: true }))).toBe(
      defaults.captureAreaGlobal,
    );
    expect(chord(new KeyboardEvent("keydown", { key: "c", metaKey: true, shiftKey: true }))).toBe(
      defaults.copyAllText,
    );
    expect(validChord("captureAreaGlobal", "A")).toBe(false);
    expect(validChord("save", "⌘Q")).toBe(false);
    expect(validChord("captureTextGlobal", "⌥⌘9")).toBe(true);
  });
});

it("checks all project frames before restoring", async () => {
  vi.stubGlobal(
    "Image",
    class {
      width = 100;
      height = 100;
      async decode() {}
    },
  );
  try {
    const frame = JSON.stringify({ objects: [], crop: null, next: 1 });
    const doc = {
      imageData: "data:image/png;base64,iVBORw0KGgoAAA",
      scale: 1,
      capturedAt: 1,
      edits: { frames: [frame], index: 0, nextStep: 1 },
    } as CaptureRecord;
    const result = await parseProject(project(doc));
    expect(result.edits).toEqual(doc.edits);
    doc.edits.frames.push(
      JSON.stringify({
        objects: [{ type: "image", src: "https://example.org/a.png", filters: [] }],
        crop: null,
        next: 1,
      }),
    );
    await expect(parseProject(project(doc))).rejects.toThrow();
  } finally {
    vi.unstubAllGlobals();
  }
});
