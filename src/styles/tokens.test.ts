import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, parseColor } from "@/lib/contrast";

const css = readFileSync(resolve(__dirname, "globals.css"), "utf8");

function block(selector: RegExp): Record<string, string> {
  const m = css.match(selector);
  const vars: Record<string, string> = {};
  if (!m) return vars;
  for (const v of m[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) vars[v[1]] = v[2].trim();
  return vars;
}

const light = block(/:root\s*\{([^}]*)\}/);
const dark = block(/\.dark\s*\{([^}]*)\}/);

/** Si el color es rgba, lo compone sobre `over` y devuelve hex. */
function resolveColor(c: string, over: string): string {
  const [r, g, b, a] = parseColor(c);
  if (a === 1) return c;
  const [br, bg, bb] = parseColor(over);
  const mix = (f: number, k: number) => Math.round(f * a + k * (1 - a));
  return "#" + [mix(r, br), mix(g, bg), mix(b, bb)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

const pairs: [fg: string, bg: string][] = [
  ["--foreground", "--background"],
  ["--foreground", "--toolbar"],
  ["--foreground", "--card"],
  ["--muted-foreground", "--background"],
  ["--muted-foreground", "--toolbar"],
  ["--muted-foreground", "--card"],
  ["--primary-foreground", "--primary"],
  ["--accent-strong", "--accent-soft"],
  ["#FFFFFF", "--destructive-solid"], // button destructive: text-white sobre bg-destructive-solid
  ["--destructive", "--card"], // text-destructive en menús
];

describe("contrastRatio", () => {
  it("blanco sobre índigo ≈ 6.29", () => {
    expect(Math.abs(contrastRatio("#FFFFFF", "#4F46E5") - 6.29)).toBeLessThan(0.01);
  });
  it("gris sobre gris claro no llega a 4.5", () => {
    expect(contrastRatio("#6B7280", "#F3F4F6")).toBeLessThan(4.5);
  });
});

describe("paridad de tokens", () => {
  it(".dark define las mismas variables que :root (salvo --radius)", () => {
    const keys = (o: Record<string, string>) => Object.keys(o).filter((k) => k !== "--radius").sort();
    expect(keys(dark)).toEqual(keys(light));
  });
});

describe.each([
  ["claro", light],
  ["oscuro", dark],
])("tokens de color (%s)", (_name, vars) => {
  it.each(pairs)("%s sobre %s >= 4.5", (fg, bg) => {
    const fgRaw = fg.startsWith("#") ? fg : vars[fg];
    expect(fgRaw, fg).toBeDefined();
    expect(vars[bg], bg).toBeDefined();
    const bgHex = resolveColor(vars[bg], vars["--card"]);
    const fgHex = resolveColor(fgRaw, bgHex);
    expect(contrastRatio(fgHex, bgHex)).toBeGreaterThanOrEqual(4.5);
  });
});
