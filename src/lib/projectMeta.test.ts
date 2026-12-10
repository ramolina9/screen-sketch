import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { AUTHOR, COPYRIGHT_YEAR, LICENSE_ID, REPO_URL } from "@/lib/appInfo";

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

const ACCEPTED = new Set([
  "MIT",
  "Apache-2.0",
  "Apache-2.0 WITH LLVM-exception",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "ISC",
  "Zlib",
  "Unicode-3.0",
  "Unicode-DFS-2016",
  "MPL-2.0",
  "CC0-1.0",
  "0BSD",
  "BSL-1.0",
]);

/**
 * Evalua una expresion SPDX: `OR` si alguna rama cumple, `AND` si cumplen todas. `leaf` recibe
 * el id completo (con `WITH`) y el id base de cada licencia.
 */
function evalSpdx(expr: string, leaf: (id: string, base: string) => boolean): boolean {
  const tokens = expr.match(/\(|\)|[^\s()]+/g) ?? [];
  let i = 0;
  const or = (): boolean => {
    let ok = and();
    while (tokens[i] === "OR") { i++; ok = and() || ok; }
    return ok;
  };
  const and = (): boolean => {
    let ok = atom();
    while (tokens[i] === "AND") { i++; ok = atom() && ok; }
    return ok;
  };
  const atom = (): boolean => {
    const tok = tokens[i++];
    if (tok === "(") { const ok = or(); i++; return ok; }
    if (tokens[i] === "WITH") { i++; return leaf(`${tok} WITH ${tokens[i++]}`, tok); }
    return leaf(tok, tok);
  };
  const ok = or();
  return ok && i === tokens.length;
}

const licenseAccepted = (expr: string) => evalSpdx(expr, (id) => ACCEPTED.has(id));

interface LicenseText {
  id: string;
  source: "package" | "spdx-template";
  text: string;
}

interface Pkg {
  name: string;
  version: string;
  license: string;
  url?: string;
  licenses: LicenseText[];
}

interface LockEntry {
  version?: string;
  name?: string;
  dev?: boolean;
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

/**
 * Paquetes instalados alcanzables desde las dependencias de produccion, segun package-lock.json
 * (resolucion de Node: node_modules anidado primero, despues los padres). Los opcionales no
 * instalados se saltean.
 */
function productionPackagesFromLock(): string[] {
  const lock: { packages: Record<string, LockEntry> } = JSON.parse(read("package-lock.json"));
  const resolve = (from: string, dep: string): string | null => {
    let base = from;
    for (;;) {
      const candidate = `${base ? `${base}/` : ""}node_modules/${dep}`;
      if (lock.packages[candidate] && existsSync(join(ROOT, candidate))) return candidate;
      if (!base) return null;
      const idx = base.lastIndexOf("/node_modules/");
      base = idx === -1 ? "" : base.slice(0, idx);
    }
  };
  const seen = new Set<string>();
  const visit = (from: string) => {
    const entry = lock.packages[from];
    const deps = { ...entry.dependencies, ...entry.optionalDependencies };
    for (const dep of Object.keys(deps)) {
      const path = resolve(from, dep);
      if (!path || seen.has(path)) continue;
      seen.add(path);
      visit(path);
    }
  };
  visit("");
  return [...seen].map((path) => {
    const entry = lock.packages[path];
    const name = entry.name ?? path.slice(path.lastIndexOf("node_modules/") + "node_modules/".length);
    return `${name}@${entry.version}`;
  });
}
/** Frases (en orden) que solo aparecen en el texto completo de cada licencia, no en un aviso. */
const phrase = (...parts: string[]) =>
  new RegExp(
    parts.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+")).join("[\\s\\S]*"),
    "i",
  );
const LICENSE_BODY: Record<string, RegExp> = {
  MIT: phrase("Permission is hereby granted, free of charge, to any person obtaining a copy of this software"),
  "Apache-2.0": phrase("TERMS AND CONDITIONS FOR USE, REPRODUCTION"),
  "BSD-2-Clause": phrase("Redistribution and use in source and binary forms"),
  "BSD-3-Clause": phrase("Redistribution and use in source and binary forms"),
  ISC: phrase("Permission to use, copy, modify", "distribute this software", "provided that the above"),
  "0BSD": phrase("Permission to use, copy, modify", "distribute this software"),
  Zlib: phrase("provided 'as-is', without any express or implied warranty"),
  "MPL-2.0": phrase("Mozilla Public License", "1. Definitions"),
  "CC0-1.0": phrase("Statement of Purpose"),
  "BSL-1.0": phrase("Permission is hereby granted, free of charge, to any person or organization"),
  "Unicode-3.0": phrase("UNICODE LICENSE V3", "Permission is hereby granted"),
  "Unicode-DFS-2016": phrase("UNICODE, INC. LICENSE AGREEMENT", "Permission is hereby granted"),
};

const licensesPath = join(ROOT, "src/assets/third-party-licenses.json");
const licenses: { js: Pkg[]; rust: Pkg[] } = existsSync(licensesPath)
  ? JSON.parse(readFileSync(licensesPath, "utf8"))
  : { js: [], rust: [] };

describe("metadatos del proyecto", () => {
  it("package.json, Cargo.toml y tauri.conf.json tienen la misma version 1.0.0", () => {
    const pkg = JSON.parse(read("package.json")).version;
    const cargo = read("src-tauri/Cargo.toml").match(/^version\s*=\s*"([^"]+)"/m)?.[1];
    const tauri = JSON.parse(read("src-tauri/tauri.conf.json")).version;
    expect([pkg, cargo, tauri]).toEqual(["1.0.0", "1.0.0", "1.0.0"]);
  });

  it("appInfo expone los datos del proyecto", () => {
    expect(REPO_URL).toBe("https://github.com/ramolina9/screen-sketch");
    expect(AUTHOR).toBe("Ricardo Molina");
    expect(COPYRIGHT_YEAR).toBe(2026);
    expect(LICENSE_ID).toBe("MIT");
  });

  it("LICENSE es MIT con el copyright del autor", () => {
    const text = read("LICENSE");
    expect(text.startsWith("MIT License")).toBe(true);
    expect(text).toContain("Copyright (c) 2026 Ricardo Molina");
  });
});

describe("licencias de terceros", () => {
  it("js incluye cada paquete de produccion instalado segun package-lock.json", () => {
    const have = new Set(licenses.js.map((p) => `${p.name}@${p.version}`));
    const missing = productionPackagesFromLock().filter((key) => !have.has(key));
    expect(missing).toEqual([]);
  });

  it("rust incluye tauri y objc2", () => {
    const names = licenses.rust.map((p) => p.name);
    expect(names).toContain("tauri");
    expect(names).toContain("objc2");
  });

  it("no incluye la propia app", () => {
    const names = [...licenses.js, ...licenses.rust].map((p) => p.name);
    expect(names).not.toContain("screen-sketch");
  });

  it("cada paquete tiene una licencia aceptada y texto para cada id que exige su expresion", () => {
    for (const p of [...licenses.js, ...licenses.rust]) {
      const key = `${p.name}@${p.version}: ${p.license}`;
      expect(licenseAccepted(p.license), key).toBe(true);
      expect(p.licenses.length, key).toBeGreaterThan(0);
      for (const l of p.licenses) expect(l.text.trim(), `${key} [${l.id}]`).not.toBe("");
      const covered = new Set(p.licenses.map((l) => l.id));
      expect(evalSpdx(p.license, (id, base) => ACCEPTED.has(id) && covered.has(base)), key).toBe(true);
    }
  });

  it("cada texto del paquete es la licencia completa de su id, no un aviso de referencia", () => {
    // p. ej. el COPYING de siphasher solo dice "Licensed under the Apache License, Version 2.0 ...".
    const bad: string[] = [];
    for (const p of [...licenses.js, ...licenses.rust]) {
      for (const l of p.licenses) {
        if (l.source !== "package") continue;
        const body = LICENSE_BODY[l.id];
        if (!body || !body.test(l.text)) bad.push(`${p.name}@${p.version} [${l.id}]`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("una plantilla conserva los avisos de copyright reales del paquete (siphasher)", () => {
    const siphasher = licenses.rust.filter((p) => p.name === "siphasher");
    expect(siphasher.length).toBeGreaterThan(0);
    for (const p of siphasher) {
      const text = p.licenses.map((l) => l.text).join("\n");
      expect(text, p.version).toContain("Copyright 2012-2016 The Rust Project Developers.");
      expect(text, p.version).toMatch(/Copyright 2016-\d{4} Frank Denis\./);
    }
  });

  it("brotli (BSD-3-Clause AND MIT) trae los dos textos", () => {
    const brotli = licenses.rust.find((p) => p.name === "brotli");
    expect(brotli?.licenses.map((l) => l.id)).toEqual(["BSD-3-Clause", "MIT"]);
  });

  it("ningun texto conserva placeholders de plantilla", () => {
    // escodegen, esprima, estraverse y esutils traen en su propio LICENSE.BSD la clausula
    // "IN NO EVENT SHALL <COPYRIGHT HOLDER> BE LIABLE"; es texto del paquete, con su copyright real.
    const upstreamDisclaimer = /SHALL <COPYRIGHT HOLDER> BE\s+LIABLE/g;
    const placeholder = /<(year|copyright holders?|owner|organization|name of author)>/i;
    for (const p of [...licenses.js, ...licenses.rust]) {
      for (const l of p.licenses) {
        const key = `${p.name}@${p.version} [${l.id}]`;
        expect(l.source, key).toMatch(/^(package|spdx-template)$/);
        const text = l.text.replace(upstreamDisclaimer, "");
        expect(text, key).not.toMatch(placeholder);
        if (l.source === "spdx-template") {
          expect(text, key).not.toMatch(/<[^<>@\s:/]+(\s[^<>@:/]+)*>/);
          expect(text, key).toMatch(new RegExp(`Copyright \\(c\\) the ${p.name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")} authors`));
        }
      }
    }
  });

  it("las listas estan ordenadas por nombre", () => {
    for (const list of [licenses.js, licenses.rust]) {
      const sorted = [...list].sort(
        (a, b) => a.name.localeCompare(b.name, "en") || a.version.localeCompare(b.version, "en"),
      );
      expect(list.map((p) => `${p.name}@${p.version}`)).toEqual(sorted.map((p) => `${p.name}@${p.version}`));
    }
  });
});
