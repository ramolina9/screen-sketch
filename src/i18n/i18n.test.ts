import { beforeEach, describe, expect, it, vi } from "vitest";
import { es } from "./es";
import { en } from "./en";
import { pt } from "./pt";
import { plural, resolveLocale, systemLanguages, useLocaleStore } from "./index";

function keyPaths(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj)
    .flatMap(([k, v]) =>
      v && typeof v === "object"
        ? keyPaths(v as Record<string, unknown>, `${prefix}${k}.`)
        : [`${prefix}${k}`],
    )
    .sort();
}

describe("resolveLocale", () => {
  it("resuelve desde los idiomas del sistema", () => {
    expect(resolveLocale("system", ["es-AR", "en"])).toBe("es");
    expect(resolveLocale("system", ["pt-PT"])).toBe("pt");
    expect(resolveLocale("system", ["fr-FR", "de"])).toBe("en");
    expect(resolveLocale("system", [])).toBe("en");
  });
  it("toma el primer idioma soportado de la lista", () => {
    expect(resolveLocale("system", ["fr", "es"])).toBe("es");
    expect(resolveLocale("system", ["fr-FR", "es-ES"])).toBe("es");
    expect(resolveLocale("system", ["pt-PT", "en"])).toBe("pt");
  });
  it("una preferencia explícita gana", () => {
    expect(resolveLocale("pt", ["es-AR"])).toBe("pt");
  });
});

describe("systemLanguages", () => {
  it("la lista que inyecta Rust gana sobre navigator.languages", () => {
    const env = {
      __SYSTEM_LANGUAGES__: ["fr-FR", "es-AR"],
      navigator: { languages: ["en-US"], language: "en-US" },
    };
    expect(systemLanguages(env)).toEqual(["fr-FR", "es-AR"]);
    expect(resolveLocale("system", systemLanguages(env))).toBe("es");
  });
  it("sin lista inyectada usa navigator.languages", () => {
    expect(systemLanguages({ navigator: { languages: ["pt-PT"], language: "pt-PT" } })).toEqual(["pt-PT"]);
  });
  it("con navigator.languages vacío usa navigator.language", () => {
    expect(systemLanguages({ navigator: { languages: [], language: "es" } })).toEqual(["es"]);
  });
  it("ignora una lista inyectada vacía o inválida", () => {
    const nav = { languages: ["pt-BR"], language: "pt-BR" };
    expect(systemLanguages({ __SYSTEM_LANGUAGES__: [], navigator: nav })).toEqual(["pt-BR"]);
    expect(systemLanguages({ __SYSTEM_LANGUAGES__: "es", navigator: nav })).toEqual(["pt-BR"]);
    expect(systemLanguages({})).toEqual([]);
  });
});

describe("useLocaleStore", () => {
  beforeEach(() => localStorage.clear());

  it("persiste la preferencia y un store nuevo la lee", async () => {
    useLocaleStore.getState().setPreference("en");
    expect(localStorage.getItem("screen-sketch-locale")).toBe("en");
    expect(useLocaleStore.getState().locale).toBe("en");

    vi.resetModules();
    const fresh = await import("./index");
    expect(fresh.useLocaleStore.getState().preference).toBe("en");
    expect(fresh.useLocaleStore.getState().locale).toBe("en");
  });
});

describe("paridad de diccionarios", () => {
  it("en y pt tienen exactamente las claves de es", () => {
    const base = keyPaths(es);
    expect(keyPaths(en)).toEqual(base);
    expect(keyPaths(pt)).toEqual(base);
  });
});

describe("plural", () => {
  it.each(["es", "en", "pt"] as const)("%s: uno/otro", (loc) => {
    expect(plural(loc, 1, { one: "uno", other: "otros" })).toBe("uno");
    expect(plural(loc, 2, { one: "uno", other: "otros" })).toBe("otros");
  });
});
