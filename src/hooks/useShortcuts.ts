import { useEffect } from "react";
import { useEditorStore } from "../store/useEditorStore";
import { actions, chord, useKeys } from "../store/preferences";
import { TOOL_DEFINITIONS } from "../types";
import { toast } from "sonner";
import { copyText, getLayerSelection, markKeyboardCopy } from "../lib/textCopy";
import { errorMessage, textCopiedMessage } from "../lib/feedback";

interface ShortcutHandlers {
  onCopy: () => void;
  onCopyAllText: () => void;
  onPaste: () => void;
  onOpen?: () => void;
  onOcr?: () => void;
  onSave: () => void;
}

export function useShortcuts({ onCopy, onCopyAllText, onPaste, onOpen, onOcr, onSave }: ShortcutHandlers) {
  const keys = useKeys();
  const { imageData, isTextEditing, setTool } = useEditorStore();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const state = useEditorStore.getState();
      if (state.pendingImage !== undefined || state.isCapturing || state.saving || state.restoring) return;
      if (e.target instanceof HTMLInputElement || document.querySelector('[role="dialog"]')) return;
      if (e.target instanceof Element && e.target.closest('[role="menu"], select, [contenteditable=true]'))
        return;
      const key = chord(e);
      const action =
        actions.find((a) => keys[a] === key) ??
        (e.ctrlKey && !e.metaKey ? actions.find((a) => keys[a] === key.replace("⌃", "⌘")) : undefined);
      if (!action || action.endsWith("Global") || action === "delete") return;
      if (state.cropDraft && ["save", "copy", "copyAllText", "ocr"].includes(action)) {
        e.preventDefault();
        return;
      }
      if (action === "undo" || action === "redo") {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("canvas-" + action));
        return;
      }
      if (isTextEditing) return;
      e.preventDefault();
      if (action === "open") return onOpen?.();
      if (action === "paste") return onPaste();
      if (!imageData) return;
      if (action === "ocr") return onOcr?.();
      if (action === "save") return onSave();
      if (action === "copyAllText") return onCopyAllText();
      if (action === "copy") {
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

      const tool = TOOL_DEFINITIONS.find((t) => t.id === action);
      if (tool) setTool(tool.id);
      else window.dispatchEvent(new CustomEvent("canvas-" + action));
    };

    const onNativePaste = (e: ClipboardEvent) => {
      if (isTextEditing || document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      onPaste();
    };

    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onNativePaste);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("paste", onNativePaste);
    };
  }, [keys, imageData, isTextEditing, onCopy, onCopyAllText, onPaste, onOpen, onOcr, onSave, setTool]);
}
