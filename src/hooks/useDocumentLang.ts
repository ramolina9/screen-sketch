import { useEffect } from "react";
import { useLocaleStore } from "@/i18n";

/** Mantiene `<html lang>` alineado con el idioma activo. */
export function useDocumentLang() {
  const locale = useLocaleStore((s) => s.locale);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
}
