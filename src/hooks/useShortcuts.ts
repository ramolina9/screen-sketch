import { useEffect } from 'react';
import { useEditorStore } from '../store/useEditorStore';
import { Tool } from '../types';
import { toast } from 'sonner';
import { copyText, getLayerSelection, markKeyboardCopy } from '../lib/textCopy';
import { errorMessage, textCopiedMessage } from '../lib/feedback';

interface ShortcutHandlers {
  onCopy: () => void;
  onCopyAllText: () => void;
  onPaste: () => void;
  onSave: () => void;
}

const TOOL_KEYS: Record<string, Tool> = {
  v: "select", a: "arrow", r: "rect",
  h: "highlight", t: "text", p: "pen", x: "pixelate",
};

export function useShortcuts({ onCopy, onCopyAllText, onPaste, onSave }: ShortcutHandlers) {
  const { imageData, isTextEditing, setTool } = useEditorStore();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      const cmdOrCtrl = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      // Undo — always allowed even during text editing
      if (cmdOrCtrl && key === "z") {
        window.dispatchEvent(new CustomEvent(e.shiftKey ? "canvas-redo" : "canvas-undo"));
        return;
      }

      // Skip clipboard/save shortcuts while a text object is being edited
      if (!isTextEditing) {
        if (cmdOrCtrl && key === "c" && imageData) {
          if (e.shiftKey) {
            e.preventDefault();
            onCopyAllText();
            return;
          }
          // Texto marcado en la capa (con Seleccionar): copia ese texto y no la imagen. Se escribe
          // acá y se previene el default, sin depender del evento `copy` nativo de WKWebView.
          e.preventDefault();
          const marked = getLayerSelection();
          if (marked) {
            markKeyboardCopy();
            copyText(marked)
              .then(() => toast.success(textCopiedMessage()))
              .catch((err) => {
                const msg = errorMessage("copyText", err);
                if (msg) toast.error(msg, { id: "copyText" });
              });
            return;
          }
          onCopy();
          return;
        }
        if (cmdOrCtrl && key === "v") {
          e.preventDefault();
          onPaste();
          return;
        }
        if (cmdOrCtrl && key === "s" && imageData) {
          e.preventDefault();
          onSave();
          return;
        }
      }

      // Single-letter tool shortcuts
      if (isTextEditing || cmdOrCtrl || !imageData) return;
      if (e.target instanceof Element && e.target.closest('[role="dialog"], [role="menu"]')) return;
      const next = TOOL_KEYS[key];
      if (next) setTool(next);
    };

    const onNativePaste = (e: ClipboardEvent) => {
      if (isTextEditing) return;
      e.preventDefault();
      onPaste();
    };

    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onNativePaste);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("paste", onNativePaste);
    };
  }, [imageData, isTextEditing, onCopy, onCopyAllText, onPaste, onSave, setTool]);
}
