import { messagesFor, type Locale } from "@/i18n";

/** «Captura 9 dic, 21:40» / «Capture Dec 9, 21:40»: día + mes corto + hora de 24 h, según el idioma. */
export function formatCaptureTitle(d: Date, locale: Locale): string {
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(d);
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  return `${messagesFor(locale).capture.titlePrefix} ${date}, ${time}`;
}

/** Nombre de archivo sugerido en el diálogo Guardar: `captura-<ts>.png` / `capture-<ts>.png`. */
export function suggestedFileName(locale: Locale, now: number): string {
  return `${messagesFor(locale).capture.fileBase}-${now}.png`;
}
