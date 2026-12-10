#!/usr/bin/env node
// Genera src/assets/third-party-licenses.json con las licencias de las dependencias
// de produccion (npm) y de los crates Rust que se distribuyen con la app.
// Falla (codigo != 0) si alguna licencia no esta en la lista aceptada o no tiene texto.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "src/assets/third-party-licenses.json");
const TEMPLATES = join(ROOT, "scripts/license-texts");
const SELF = "screen-sketch";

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

function fail(message) {
  console.error(`third-party-licenses: ${message}`);
  process.exit(1);
}

// --- Expresiones SPDX -------------------------------------------------------
// Gramatica: or := and ("OR" and)* ; and := atom ("AND" atom)* ;
// atom := "(" or ")" | id ["WITH" id]

function parseSpdx(expr) {
  const tokens = expr.match(/\(|\)|[^\s()]+/g) ?? [];
  let i = 0;
  const peek = () => tokens[i];
  const next = () => tokens[i++];
  function parseOr() {
    const terms = [parseAnd()];
    while (peek() === "OR") { next(); terms.push(parseAnd()); }
    return terms.length === 1 ? terms[0] : { op: "OR", terms };
  }
  function parseAnd() {
    const terms = [parseAtom()];
    while (peek() === "AND") { next(); terms.push(parseAtom()); }
    return terms.length === 1 ? terms[0] : { op: "AND", terms };
  }
  function parseAtom() {
    const tok = next();
    if (tok === "(") {
      const inner = parseOr();
      if (next() !== ")") throw new Error(`unclosed parenthesis in "${expr}"`);
      return inner;
    }
    if (!tok || ["OR", "AND", "WITH", ")"].includes(tok)) throw new Error(`invalid expression "${expr}"`);
    if (peek() === "WITH") { next(); return { id: `${tok} WITH ${next()}`, base: tok }; }
    return { id: tok, base: tok };
  }
  const tree = parseOr();
  if (i !== tokens.length) throw new Error(`invalid expression "${expr}"`);
  return tree;
}

/** `OR`: alguna rama aceptada; `AND`: todas; `WITH`: la combinacion exacta debe estar aceptada. */
function accepted(node) {
  if (node.op === "OR") return node.terms.some(accepted);
  if (node.op === "AND") return node.terms.every(accepted);
  return ACCEPTED.has(node.id);
}

/**
 * Ids base que tienen que tener texto. `AND`: todos. `OR`: una sola rama aceptada, en este orden
 * de preferencia: cubierta por `available` (textos reales del paquete) y por `preferred` (lo que
 * eligio cargo-about); cubierta por `available`; cubierta por `preferred`; la primera. Entre
 * ramas equivalentes gana la que aparece antes en ACCEPTED (MIT primero).
 */
function chooseIds(node, available, preferred = available) {
  const pick = (t) => chooseIds(t, available, preferred);
  if (node.op === "AND") return node.terms.flatMap(pick);
  if (node.op === "OR") {
    const rank = (t) => (t.op ? ACCEPTED.size : [...ACCEPTED].indexOf(t.id));
    const options = node.terms.filter(accepted).sort((x, y) => rank(x) - rank(y));
    const within = (set) => (t) => pick(t).every((id) => set.has(id));
    const best =
      options.find((t) => within(available)(t) && within(preferred)(t)) ??
      options.find(within(available)) ??
      options.find(within(preferred)) ??
      options[0];
    return pick(best);
  }
  return [node.base];
}

function checkLicense(pkg, expr) {
  let tree;
  try {
    tree = parseSpdx(expr);
  } catch (err) {
    fail(`${pkg}: ${err.message}`);
  }
  if (!accepted(tree)) fail(`${pkg}: license not accepted "${expr}"`);
  return tree;
}

/** Nombre de persona sin email ni URL: "Ana <a@b.c> (https://x)" -> "Ana". */
function personName(person) {
  const raw = typeof person === "string" ? person : person?.name;
  return raw ? raw.replace(/<[^>]*>/g, "").replace(/\([^)]*\)/g, "").trim() : "";
}

/**
 * Las plantillas SPDX traen la linea "Copyright (c) <year> <copyright holders>". Para un
 * paquete sin archivo de licencia se reemplaza por la atribucion que dan sus metadatos.
 */
function fillCopyright(text, pkgName, authors, url) {
  const names = [...new Set(authors.map(personName).filter(Boolean))];
  const lines = [`Copyright (c) the ${pkgName} authors`];
  if (names.length) lines.push(`Authors: ${names.join(", ")}`);
  if (url) lines.push(`Repository: ${url}`);
  const line = /^.*copyright.*<[^>\n]+>.*$/gim;
  // Plantillas sin linea de copyright (p. ej. Apache-2.0): la atribucion va al principio.
  const filled = line.test(text) ? text.replace(line, lines.join("\n")) : `${lines.join("\n")}\n\n${text}`;
  const leftover = filled.match(/<[^<>@\s:/]+(\s[^<>@:/]+)*>/);
  if (leftover) fail(`${pkgName}: template still has the placeholder ${leftover[0]}`);
  return filled;
}

const byName = (a, b) => a.name.localeCompare(b.name, "en") || a.version.localeCompare(b.version, "en");

// --- Textos por id ----------------------------------------------------------

/** Regex con las frases en orden, tolerante a saltos de linea y espacios entre palabras. */
function phrase(...parts) {
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
  return new RegExp(parts.map(esc).join("[\\s\\S]*"), "i");
}

/**
 * Frases del cuerpo de cada licencia: solo aparecen en el texto completo, no en un aviso de
 * referencia como "Licensed under the Apache License, Version 2.0 <LICENSE-APACHE> or MIT".
 */
const LICENSE_BODY = {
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

/** El texto contiene el cuerpo completo de la licencia `id`. */
function hasBody(id, text) {
  return LICENSE_BODY[id]?.test(text) ?? false;
}

/** Ids SPDX cuyo texto completo aparece en un archivo de licencia (puede haber varios en uno). */
function detectIds(text) {
  const ids = [];
  if (hasBody("Apache-2.0", text)) ids.push("Apache-2.0");
  if (hasBody("MIT", text)) ids.push("MIT");
  if (hasBody("BSD-2-Clause", text))
    ids.push(/Neither the name|names of (its|the)\s+contributors/i.test(text) ? "BSD-3-Clause" : "BSD-2-Clause");
  if (hasBody("0BSD", text)) ids.push(hasBody("ISC", text) ? "ISC" : "0BSD");
  for (const id of ["Zlib", "MPL-2.0", "CC0-1.0", "BSL-1.0", "Unicode-3.0", "Unicode-DFS-2016"])
    if (hasBody(id, text)) ids.push(id);
  return ids;
}

/** Archivos LICENSE*, LICENCE* y COPYING* de una carpeta con los ids que contiene cada uno. */
function readLicenseFiles(dir) {
  return licenseFiles(dir).map((f) => {
    const text = readFileSync(join(dir, f), "utf8").trim();
    return { text, ids: detectIds(text) };
  });
}

/**
 * Arma `[{ id, source, text }]` (uno por id, ordenado). Para cada id usa, en orden: `preferred(id)`
 * (texto real ya resuelto, p. ej. por cargo-about) si trae el cuerpo de la licencia; los archivos
 * del paquete que la contienen completa; `fallback(id)` (plantilla, con la atribucion de los
 * metadatos). Un aviso de referencia nunca cuenta como texto de la licencia.
 */
function assembleTexts(ids, files, preferred, fallback, attribution) {
  const unique = [...new Set(ids)].sort((a, b) => a.localeCompare(b, "en"));
  const used = new Set();
  const texts = unique.map((id) => {
    const real = preferred(id);
    if (real && hasBody(id, real)) return { id, source: "package", text: real };
    let own = files.filter((f) => f.ids.includes(id));
    // Archivo sin licencia reconocida (variante no estandar): solo si trae el cuerpo de ese id.
    if (!own.length && unique.length === 1) own = files.filter((f) => !f.ids.length && hasBody(id, f.text));
    if (own.length) {
      own.forEach((f) => used.add(f));
      return { id, source: "package", text: own.map((f) => f.text).join("\n\n---\n\n") };
    }
    return { id, source: "spdx-template", text: fillCopyright(fallback(id), ...attribution) };
  });
  // Los avisos de copyright reales de los archivos que no se usaron como cuerpo (p. ej. el COPYING
  // de siphasher, que solo remite a las licencias) se anteponen a cada plantilla. Un archivo cuyo
  // texto ya va en un texto real (p. ej. el que eligio cargo-about) cuenta como usado.
  const shipped = texts.filter((t) => t.source === "package").map((t) => t.text);
  const notices = copyrightLines(files.filter((f) => !used.has(f) && !shipped.some((t) => t.includes(f.text))));
  if (notices.length)
    for (const t of texts) if (t.source === "spdx-template") t.text = `${notices.join("\n")}\n\n${t.text}`;
  return texts;
}

/** Lineas "Copyright ..." reales (sin placeholders de plantilla), sin repetir y en orden. */
function copyrightLines(files) {
  const placeholder = /\[(yyyy|year|name of copyright owner)\]|<(year|copyright holders?|owner|organization)>/i;
  const lines = files.flatMap((f) =>
    f.text
      .split("\n")
      .filter((l) => /^\s*Copyright\b/i.test(l) && !placeholder.test(l))
      .map((l) => l.trim()),
  );
  return [...new Set(lines)];
}

/** Texto estandar de `scripts/license-texts/<id>.txt`. */
function templateText(key, id) {
  const tpl = join(TEMPLATES, `${id}.txt`);
  if (!existsSync(tpl)) fail(`${key}: no license file and no standard text for ${id}`);
  return readFileSync(tpl, "utf8").trim();
}

// --- JS ---------------------------------------------------------------------

function npmTree() {
  const res = spawnSync("npm", ["ls", "--omit=dev", "--all", "--json", "--long"], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  try {
    return JSON.parse(res.stdout);
  } catch {
    fail(`npm ls failed:\n${res.stderr}`);
  }
}

function licenseFiles(dir) {
  return readdirSync(dir)
    .filter((f) => /^(licen[cs]e|copying)/i.test(f) && !/\.spdx$/i.test(f) && !/ \d+(\.[^.]*)?$/.test(f))
    .sort();
}

function declaredLicense(pj) {
  if (typeof pj.license === "string") return pj.license;
  if (pj.license?.type) return pj.license.type;
  if (Array.isArray(pj.licenses) && pj.licenses.length)
    return pj.licenses.map((l) => (typeof l === "string" ? l : l.type)).join(" OR ");
  return null;
}

function repoUrl(pj) {
  const raw = typeof pj.repository === "string" ? pj.repository : pj.repository?.url;
  const url = pj.homepage || raw;
  if (!url) return undefined;
  return url.replace(/^git\+/, "").replace(/^git:\/\//, "https://").replace(/\.git$/, "");
}

function collectJs() {
  // Se recorre todo el arbol: un paquete puede aparecer primero como nodo "deduped" (sin
  // `dependencies`) y mas adelante con su subarbol completo. Se deduplica la salida, no el recorrido.
  const seen = new Map();
  const walk = (deps, trail) => {
    for (const [name, node] of Object.entries(deps ?? {})) {
      const here = `${trail} > ${name}`;
      if (node.missing) fail(`${here} is not installed (run npm install)`);
      // Opcionales no instalados (nodo vacio) y copias sueltas sin package.json real.
      if (node.extraneous || !node.version || !node.path) continue;
      const key = `${name}@${node.version}`;
      if (!seen.has(key)) seen.set(key, node.path);
      walk(node.dependencies, here);
    }
  };
  walk(npmTree().dependencies, "screen-sketch");

  const pkgs = [];
  for (const [key, dir] of seen) {
    const pj = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    if (pj.name === SELF) continue;
    const license = declaredLicense(pj);
    if (!license) fail(`${key}: package.json declares no license`);
    const tree = checkLicense(key, license);

    const files = readLicenseFiles(dir);
    const ids = chooseIds(tree, new Set(files.flatMap((f) => f.ids)));
    const url = repoUrl(pj);
    const authors = [pj.author, ...(pj.contributors ?? [])].filter(Boolean);
    const texts = assembleTexts(ids, files, () => null, (id) => templateText(key, id), [pj.name, authors, url]);
    const pkg = { name: pj.name, version: pj.version, license };
    if (url) pkg.url = url;
    pkg.licenses = texts;
    pkgs.push(pkg);
  }
  return pkgs.sort(byName);
}

// --- Rust -------------------------------------------------------------------

function collectRust() {
  const probe = spawnSync("cargo", ["about", "--version"], { encoding: "utf8" });
  if (probe.status !== 0) fail("cargo-about is missing. Install it with:\n  cargo install cargo-about --locked --features cli");

  let out;
  try {
    out = execFileSync(
      "cargo",
      ["about", "generate", "--manifest-path", "Cargo.toml", "--target", "aarch64-apple-darwin", "--fail", "about.hbs"],
      { cwd: join(ROOT, "src-tauri"), encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "inherit"] },
    );
  } catch {
    fail("cargo about generate failed (see the error above)");
  }
  const data = JSON.parse(out);

  // cargo-about elige que licencias aplicar a cada crate (una rama de cada OR). Solo detecta
  // archivos cuyo nombre reconoce (p. ej. ignora LICENSE_MIT) y si no encuentra uno usa el texto
  // canonico (sourcePath null), sin el aviso de copyright real del crate.
  const chosen = new Map();
  for (const lic of data.licenses) {
    for (const user of lic.usedBy) {
      const key = `${user.name}@${user.version}`;
      if (!chosen.has(key)) chosen.set(key, new Map());
      const byId = chosen.get(key);
      if (!byId.has(lic.id)) byId.set(lic.id, []);
      byId.get(lic.id).push({ text: lic.text.trim(), canonical: !lic.sourcePath });
    }
  }

  const pkgs = [];
  for (const c of data.crates) {
    if (c.name === SELF) continue;
    const key = `${c.name}@${c.version}`;
    const license = c.license.replace(/\s+/g, " ").trim();
    checkLicense(key, license);
    const byId = chosen.get(key);
    if (!byId?.size) fail(`${key}: cargo-about found no license text`);

    // Textos reales que encontro cargo-about, por id; los canonicos solo sirven de plantilla.
    const real = (id) => {
      const texts = (byId.get(id) ?? []).filter((t) => !t.canonical).map((t) => t.text).sort();
      return texts.length ? texts.join("\n\n---\n\n") : null;
    };
    const files = readLicenseFiles(dirname(c.manifestPath));
    const withBody = [...byId.keys()].filter((id) => {
      const text = real(id);
      return text !== null && hasBody(id, text);
    });
    const available = new Set([...withBody, ...files.flatMap((f) => f.ids)]);
    const ids = chooseIds(parseSpdx(license), available, new Set(byId.keys()));
    const fallback = (id) => (byId.has(id) ? byId.get(id)[0].text : templateText(key, id));
    const texts = assembleTexts(ids, files, real, fallback, [c.name, c.authors ?? [], c.repository]);
    const pkg = { name: c.name, version: c.version, license };
    if (c.repository) pkg.url = c.repository;
    pkg.licenses = texts;
    pkgs.push(pkg);
  }
  return pkgs.sort(byName);
}

const result = { js: collectJs(), rust: collectRust() };
const json = `${JSON.stringify(result, null, 2)}\n`;
const summary = `${result.js.length} npm packages, ${result.rust.length} crates`;
// Solo se reescribe si cambio: un build en otra maquina no toca el archivo sin necesidad.
if (existsSync(OUT) && readFileSync(OUT, "utf8") === json) {
  console.log(`third-party-licenses: ${summary}, ${OUT} unchanged`);
} else {
  writeFileSync(OUT, json);
  console.log(`third-party-licenses: ${summary} -> ${OUT}`);
}
