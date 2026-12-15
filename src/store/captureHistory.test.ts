import { beforeEach, describe, expect, it, vi } from "vitest";
import { type CaptureRecord, recentCaptures, rememberCurrent, removeCapture, useCaptureHistory } from "./captureHistory";
import { useEditorStore } from "./useEditorStore";

const record = (id: string): CaptureRecord => ({
  id, imageData: "data:image/png;base64,AAA", preview: "thumb", width: 320, height: 240,
  capturedAt: 123456, scale: 0.5, savedSnapshot: "original",
  edits: { frames: ["original", "arrow", "rect"], index: 1, nextStep: 3 },
});

beforeEach(() => {
  useCaptureHistory.setState(useCaptureHistory.getInitialState(), true);
  useEditorStore.setState(useEditorStore.getInitialState(), true);
});

describe("Historial de capturas", () => {
  it("conserva las 20 más recientes y actualiza una entrada sin duplicarla", () => {
    const old = Array.from({ length: 25 }, (_, i) => record(String(i)));
    const items = recentCaptures([{ ...record("3"), preview: "edited" }, ...old]);
    expect(items).toHaveLength(20);
    expect(items[0].preview).toBe("edited");
    expect(items.filter(item => item.id === "3")).toHaveLength(1);
    expect(items.at(-1)?.id).toBe("19");
  });

  it("una captura borrada no reaparece hasta solicitarlo explícitamente", () => {
    const archiveFn = vi.fn(() => record("one"));
    useEditorStore.setState({ captureId: "one", archiveFn });
    rememberCurrent();
    removeCapture("one");
    rememberCurrent();
    expect(useCaptureHistory.getState().entries).toEqual([]);
    rememberCurrent(true);
    expect(useCaptureHistory.getState().entries).toEqual([record("one")]);
    removeCapture();
    expect(useCaptureHistory.getState().entries).toEqual([]);
  });

  it("al recuperar conserva fecha y referencia de guardado y no reutiliza OCR anterior", () => {
    const entry = record("one");
    useEditorStore.setState({ imageData: entry.imageData, textStatus: "ready", nextStep: 9 });
    useEditorStore.getState().setImageData(entry.imageData, entry);
    expect(useEditorStore.getState()).toMatchObject({
      resume: entry, captureId: entry.id, restoring: true, savedSnapshot: "original",
      imageInfo: { capturedAt: new Date(123456) }, textStatus: "reading", textLines: [],
    });
  });

  it("no archiva el estado intermedio durante una restauración", () => {
    const archiveFn = vi.fn(() => record("one"));
    useEditorStore.setState({ restoring: true, archiveFn });
    expect(rememberCurrent()).toBe(false);
    expect(archiveFn).not.toHaveBeenCalled();
  });
});
