import "@testing-library/jest-dom/vitest";
import { beforeEach } from "vitest";
import { useLocaleStore } from "@/i18n";

// Los tests existentes asumen textos en español.
beforeEach(() => {
  localStorage.clear();
  useLocaleStore.getState().setPreference("es");
});
