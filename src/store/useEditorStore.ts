import { create } from 'zustand';
import { Tool, PALETTE_COLORS, TextLine, NormRect } from '../types';

interface EditorState {
  tool: Tool;
  color: string;
  strokeWidth: number;
  imageData: string | null;
  imageInfo: { width: number; height: number; capturedAt: Date } | null;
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
  setImageData: (data: string | null) => void;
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
  color: PALETTE_COLORS[0].value,
  strokeWidth: 3.5,
  imageData: null,
  imageInfo: null,
  isCapturing: false,
  isTextEditing: false,
  textLines: [],
  textStatus: 'idle',
  pixelatedRects: [],
  aboutOpen: false,
  exportCanvasFn: null,
  
  setTool: (tool) => set({ tool }),
  setColor: (color) => set({ color }),
  setStrokeWidth: (strokeWidth) => set({ strokeWidth }),
  // La misma imagen no recarga el lienzo ni vuelve a leer el texto: no hay nada que resetear
  // (y borrar los pixelados dejaría su texto a la vista cuando llegue la lectura en curso).
  setImageData: (imageData) =>
    set((s) => imageData === s.imageData ? {} : {
      imageData,
      imageInfo: imageData === null ? null : { width: 0, height: 0, capturedAt: new Date() },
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
      if (forImage !== s.imageData) return {};
      return lines ? { textLines: lines, textStatus: 'ready' } : { textLines: [], textStatus: 'error' };
    }),
  setPixelatedRects: (pixelatedRects) => set({ pixelatedRects }),
  setAboutOpen: (aboutOpen) => set({ aboutOpen }),
  setExportCanvasFn: (exportCanvasFn) => set({ exportCanvasFn }),
}));
