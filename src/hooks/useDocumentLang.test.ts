import { describe, it, expect } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useDocumentLang } from "./useDocumentLang";
import { useLocaleStore } from "@/i18n";

describe("useDocumentLang", () => {
  it("el lang del <html> sigue al idioma activo", () => {
    renderHook(() => useDocumentLang());
    expect(document.documentElement.lang).toBe("es");
    act(() => useLocaleStore.getState().setPreference("en"));
    expect(document.documentElement.lang).toBe("en");
    act(() => useLocaleStore.getState().setPreference("pt"));
    expect(document.documentElement.lang).toBe("pt");
  });
});
