import { useState, useEffect } from "react";

export type ThemePreference = "light" | "dark" | "system";

const STORAGE_KEY = "screen-sketch-theme";

/** Read the system dark mode preference */
function systemIsDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** Apply / remove the `dark` class on <html> */
function applyTheme(pref: ThemePreference) {
  const isDark = pref === "dark" || (pref === "system" && systemIsDark());
  document.documentElement.classList.toggle("dark", isDark);
}

export function useTheme() {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => {
    try {
      return (localStorage.getItem(STORAGE_KEY) as ThemePreference) ?? "system";
    } catch {
      return "system";
    }
  });

  useEffect(() => {
    // Apply immediately on mount and on every preference change
    applyTheme(preference);
    try {
      localStorage.setItem(STORAGE_KEY, preference);
    } catch { /* ignore */ }

    // When tracking the system, listen for OS-level changes
    if (preference === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      const handler = () => applyTheme("system");
      mq.addEventListener("change", handler);
      return () => mq.removeEventListener("change", handler);
    }
  }, [preference]);

  return {
    preference,
    setPreference: (p: ThemePreference) => setPreferenceState(p),
  };
}
