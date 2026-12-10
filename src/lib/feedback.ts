import { plural, t, useLocaleStore } from "@/i18n";
import type { CopyAllOutcome } from "@/lib/textCopy";

export type FeedbackAction = "paste" | "captureArea" | "captureFullscreen" | "captureText" | "copy" | "copyText" | "save";

/**
 * Aviso traducido para un error de `action`. Los comandos de Rust devuelven códigos estables
 * (`capture_cancelled`, `no_image`, `write_failed`, `ocr_failed`…; el detalle técnico queda en su
 * log). Cancelar no avisa, sin imagen tiene su aviso, y cualquier otro código o texto libre se
 * muestra con el aviso genérico de la acción: nunca el texto crudo.
 */
export function errorMessage(action: FeedbackAction, err: unknown): string | null {
  const code = (err instanceof Error ? err.message : String(err)).trim();
  const m = t().feedback;
  if (code === "capture_cancelled") return null;
  if (code === "no_image") return m.noImage;
  return m.errors[action];
}

export function savedMessage(path: string): string {
  return t().feedback.saved(path.slice(path.lastIndexOf("/") + 1));
}

/** «Texto copiado», con la cantidad de líneas si se sabe: «Texto copiado (3 líneas)». */
export function textCopiedMessage(lines?: number): string {
  const m = t().feedback;
  if (lines === undefined) return m.textCopied;
  return m.textCopiedLines(lines, plural(useLocaleStore.getState().locale, lines, m.lines));
}

/** Estado del panel de texto: «3 líneas detectadas». */
export function linesDetectedMessage(n: number): string {
  return `${n} ${plural(useLocaleStore.getState().locale, n, t().panel.linesDetected)}`;
}

/** Aviso de «Copiar todo el texto» (⌘⇧C) según lo que pasó. */
export function copyAllTextMessage(outcome: CopyAllOutcome): { kind: "success" | "error"; text: string } {
  switch (outcome.status) {
    case "copied":
      return { kind: "success", text: textCopiedMessage(outcome.lines) };
    case "reading":
      return { kind: "error", text: t().feedback.stillReading };
    case "empty":
      return { kind: "error", text: t().feedback.noTextToCopy };
  }
}

export type TextCapturedOutcome =
  | { status: "copied"; lines: number }
  | { status: "empty" }
  | { status: "failed" };

export function textCapturedMessage(outcome: TextCapturedOutcome): { kind: "success" | "error"; text: string } {
  switch (outcome.status) {
    case "copied":
      return { kind: "success", text: textCopiedMessage(outcome.lines) };
    case "empty":
      return { kind: "error", text: t().feedback.noTextInArea };
    case "failed":
      return { kind: "error", text: t().feedback.readFailed };
  }
}
