import type { CaptureRecord } from "./captureHistory";
import { create } from 'zustand';
import { usePrefs } from "./preferences";
import { Tool, palettes, TextLine, NormRect } from '../types';

interface EditorState {
  tool: Tool;
  color: string;
  strokeWidth: number;
  captureId: string;
  resume: CaptureRecord | null;
  archiveFn: (() => CaptureRecord | null) | null;
  imageData: string | null;
  croppedSource: string | null;
  nextStep: number;
  cropDraft: NormRect | null;
  imageInfo: { width: number; height: number; capturedAt: Date } | null;
  snapshot: string;
  savedSnapshot: string;
  restoring: boolean;
  saving: boolean;
  pendingImage: string | null | undefined;
  canUndo: boolean;
  canRedo: boolean;
  isCapturing: boolean;
  isTextEditing: boolean;
  /** Texto reconocido en la imagen actual (se lee en segundo plano al cargarla). */
  textLines: TextLine[];
  textStatus: "idle" | "reading" | "ready" | "error";
  /** Áreas pixeladas, normalizadas respecto de la imagen: su texto nunca se copia. */
  pixelatedRects: NormRect[];
  /** Diálogo «Acerca de» abierto (lo abren el menú ⋯, la bandeja y el menú de la app). */
  aboutOpen: boolean;
  
  setTool: (tool: Tool) => void;
  setColor: (color: string) => void;
  setStrokeWidth: (width: number) => void;
  setImageData: (data: string | null, resume?: CaptureRecord) => void;
  setImageSize: (width: number, height: number) => void;
  setIsCapturing: (capturing: boolean) => void;
  setIsTextEditing: (editing: boolean) => void;
  /** Guarda el texto leído de `forImage`; si ya no es la imagen actual, lo descarta. `null` = error. */
  setText: (forImage: string, lines: TextLine[] | null) => void;
  setPixelatedRects: (rects: NormRect[]) => void;
  setAboutOpen: (open: boolean) => void;
  
  // Export canvas function passing from deep canvas component
  exportCanvasFn: (() => string) | null;
  setExportCanvasFn: (fn: (() => string) | null) => void;
}

export const useEditorStore = create<EditorState>((set) => ({
  tool: 'arrow',
  color: palettes[usePrefs.getState().palette][usePrefs.getState().swatch].value,
  strokeWidth: 3.5,
  captureId: "",
  resume: null,
  archiveFn: null,
  imageData: null,
  croppedSource: null,
  cropDraft: null,
  nextStep: 1,
  imageInfo: null,
  snapshot: "",
  savedSnapshot: "",
  restoring: false,
  saving: false,
  pendingImage: undefined,
  canUndo: false,
  canRedo: false,
  isCapturing: false,
  isTextEditing: false,
  textLines: [],
  textStatus: 'idle',
  pixelatedRects: [],
  aboutOpen: false,
  exportCanvasFn: null,
  
  setTool: (tool) => set({ tool, cropDraft: null }),
  setColor: (color) => set({ color }),
  setStrokeWidth: (strokeWidth) => set({ strokeWidth }),
  // La misma imagen no recarga el lienzo ni vuelve a leer el texto: no hay nada que resetear
  // (y borrar los pixelados dejaría su texto a la vista cuando llegue la lectura en curso).
  setImageData: (imageData, resume) =>
    set((s) => imageData === s.imageData && !resume ? {} : {
      captureId: resume?.id ?? (imageData ? crypto.getRandomValues(new Uint32Array(4)).join("-") : ""),
      resume: resume ?? null,
      archiveFn: null,
      imageData,
      croppedSource: null,
      cropDraft: null,
      nextStep: 1,
      snapshot: "",
      savedSnapshot: resume?.savedSnapshot ?? "",
      restoring: !!resume,
      pendingImage: undefined,
      canUndo: false,
      canRedo: false,
      isTextEditing: false,
      imageInfo: imageData === null ? null : { width: 0, height: 0, capturedAt: new Date(resume?.capturedAt ?? Date.now()) },
      textLines: [],
      textStatus: imageData ? 'reading' : 'idle',
      pixelatedRects: [],
    }),
  setImageSize: (width, height) =>
    set((s) => (s.imageInfo ? { imageInfo: { ...s.imageInfo, width, height } } : {})),
  setIsCapturing: (isCapturing) => set({ isCapturing }),
  setIsTextEditing: (isTextEditing) => set({ isTextEditing }),
  setText: (forImage, lines) =>
    set((s) => {
      if (forImage !== (s.croppedSource ?? s.imageData)) return {};
      return lines ? { textLines: lines, textStatus: 'ready' } : { textLines: [], textStatus: 'error' };
    }),
  setPixelatedRects: (pixelatedRects) => set({ pixelatedRects }),
  setAboutOpen: (aboutOpen) => set({ aboutOpen }),
  setExportCanvasFn: (exportCanvasFn) => set({ exportCanvasFn }),
}));
