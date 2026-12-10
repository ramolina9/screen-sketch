import { describe, it, expect } from "vitest";
import { messagesFor, useLocaleStore } from "@/i18n";
import { copyAllTextMessage, errorMessage, linesDetectedMessage, savedMessage, textCapturedMessage, textCopiedMessage } from "@/lib/feedback";

describe("errorMessage", () => {
  it("mapea errores conocidos", () => {
    expect(errorMessage("paste", "no_image")).toBe("No hay imagen en el portapapeles");
    expect(errorMessage("captureArea", "capture_cancelled")).toBeNull();
    expect(errorMessage("save", "write_failed")).toBe("No se pudo guardar la imagen");
    expect(errorMessage("copy", "clipboard_failed")).toBe("No se pudo copiar la imagen");
    expect(errorMessage("captureFullscreen", "capture_not_created")).toBe("No se pudo capturar la pantalla");
    expect(errorMessage("captureArea", "window_not_found")).toBe("No se pudo capturar el área");
    expect(errorMessage("captureText", "ocr_failed")).toBe("No se pudo leer el texto");
  });

  it("texto libre o código desconocido: genérico de la acción, sin el texto crudo", () => {
    expect(errorMessage("save", new Error("EACCES"))).toBe("No se pudo guardar la imagen");
    expect(errorMessage("paste", "z")).toBe("No se pudo pegar la imagen");
    expect(errorMessage("copyText", "otro_codigo")).toBe("No se pudo copiar el texto");
  });

  it("en: traduce el código y no anexa texto en español", () => {
    useLocaleStore.getState().setPreference("en");
    expect(errorMessage("save", "write_failed")).toBe("Couldn't save the image");
    const msg = errorMessage("save", "Error al guardar el archivo: x");
    expect(msg).not.toContain("Error al");
    expect(msg).toBe("Couldn't save the image");
    expect(errorMessage("captureArea", "capture_cancelled")).toBeNull();
    expect(errorMessage("paste", "no_image")).toBe(messagesFor("en").feedback.noImage);
    expect(errorMessage("paste", "no_image")).not.toBe(messagesFor("es").feedback.noImage);
  });
});

describe("savedMessage", () => {
  it("usa el basename", () => {
    expect(savedMessage("/Users/r/Desktop/captura-1.png")).toBe("Guardado en captura-1.png");
  });
});

describe("textCapturedMessage", () => {
  it("avisa el resultado del OCR", () => {
    expect(textCapturedMessage({ status: "copied", lines: 3 })).toEqual({ kind: "success", text: "Texto copiado (3 líneas)" });
    expect(textCapturedMessage({ status: "copied", lines: 1 })).toEqual({ kind: "success", text: "Texto copiado (1 línea)" });
    expect(textCapturedMessage({ status: "empty" })).toEqual({ kind: "error", text: "No se encontró texto en el área" });
    expect(textCapturedMessage({ status: "failed" })).toEqual({ kind: "error", text: "No se pudo leer el texto" });
  });
});

describe("textCopiedMessage", () => {
  it("con cantidad la pone con su plural; sin cantidad, solo el aviso", () => {
    expect(textCopiedMessage(3)).toBe("Texto copiado (3 líneas)");
    expect(textCopiedMessage(1)).toBe("Texto copiado (1 línea)");
    expect(textCopiedMessage()).toBe("Texto copiado");
  });
});

describe("linesDetectedMessage", () => {
  it("usa plural() en los tres idiomas", () => {
    expect(linesDetectedMessage(1)).toBe("1 línea detectada");
    expect(linesDetectedMessage(4)).toBe("4 líneas detectadas");
    useLocaleStore.getState().setPreference("en");
    expect(linesDetectedMessage(1)).toBe("1 line detected");
    expect(linesDetectedMessage(2)).toBe("2 lines detected");
    useLocaleStore.getState().setPreference("pt");
    expect(linesDetectedMessage(1)).toBe("1 linha detectada");
    expect(linesDetectedMessage(3)).toBe("3 linhas detectadas");
    useLocaleStore.getState().setPreference("es");
  });
});

describe("copyAllTextMessage", () => {
  it("avisa copiado con la cantidad, lectura en curso o falta de texto", () => {
    expect(copyAllTextMessage({ status: "copied", lines: 2 })).toEqual({ kind: "success", text: "Texto copiado (2 líneas)" });
    expect(copyAllTextMessage({ status: "reading" })).toEqual({ kind: "error", text: "Todavía se está leyendo el texto" });
    expect(copyAllTextMessage({ status: "empty" })).toEqual({ kind: "error", text: "No hay texto para copiar" });
  });
});

describe("otros idiomas", () => {
  it("en: textos en inglés con plural", () => {
    useLocaleStore.getState().setPreference("en");
    expect(textCopiedMessage(1)).toBe("Text copied (1 line)");
    expect(textCopiedMessage(3)).toBe("Text copied (3 lines)");
    expect(errorMessage("save", "x")).toMatch(/^Couldn't save the image/);
    expect(savedMessage("/a/b/capture-1.png")).toBe("Saved to capture-1.png");
  });
  it("pt: textos en portugués con plural", () => {
    useLocaleStore.getState().setPreference("pt");
    expect(textCopiedMessage(3)).toBe("Texto copiado (3 linhas)");
    expect(textCopiedMessage(1)).toBe("Texto copiado (1 linha)");
    expect(copyAllTextMessage({ status: "empty" }).text).toBe("Não há texto para copiar");
  });
});
