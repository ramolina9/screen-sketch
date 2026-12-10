import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SRC = join(process.cwd(), "src");
const SPANISH = /[áéíóúñ¿¡«»ÁÉÍÓÚÑ]/;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return path === join(SRC, "i18n") ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

/** Reemplaza los comentarios (`// …` y `/* … *\/`) por espacios, sin tocar strings ni saltos de línea. */
export function stripComments(src: string): string {
  let out = "";
  let i = 0;
  let quote: string | null = null;
  while (i < src.length) {
    const c = src[i];
    const next = src[i + 1];
    if (quote) {
      out += c;
      if (c === "\\") { out += next ?? ""; i += 2; continue; }
      if (c === quote) quote = null;
      i++;
    } else if (c === "/" && next === "/") {
      while (i < src.length && src[i] !== "\n") { out += " "; i++; }
    } else if (c === "/" && next === "*") {
      const end = src.indexOf("*/", i + 2);
      const stop = end === -1 ? src.length : end + 2;
      out += src.slice(i, stop).replace(/[^\n]/g, " ");
      i = stop;
    } else {
      if (c === '"' || c === "'" || c === "`") quote = c;
      out += c;
      i++;
    }
  }
  return out;
}

describe("sin textos fijos en español fuera de src/i18n", () => {
  it("stripComments quita comentarios y conserva strings", () => {
    const code = 'const a = "http://x"; // ñandú\n/* «á» */ const b = \'é\';';
    const stripped = stripComments(code);
    expect(stripped).toContain('"http://x"');
    expect(stripped).toContain("'é'");
    expect(stripped).not.toMatch(/ñandú|«á»/);
    expect(stripped.split("\n")).toHaveLength(2);
  });

  it("ningún literal ni texto JSX lleva á é í ó ú ñ ¿ ¡ « »", () => {
    const hits = sourceFiles(SRC).flatMap((file) =>
      stripComments(readFileSync(file, "utf8"))
        .split("\n")
        .flatMap((line, n) => (SPANISH.test(line) ? [`${relative(process.cwd(), file)}:${n + 1}: ${line.trim()}`] : [])),
    );
    expect(hits, hits.join("\n")).toEqual([]);
  });
});
