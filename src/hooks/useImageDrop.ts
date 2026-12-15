import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { toast } from "sonner";
import { t } from "@/i18n";
import { useEditorStore } from "@/store/useEditorStore";

function available() {
  const s = useEditorStore.getState();
  return !s.isCapturing && !s.saving && !s.restoring && s.pendingImage === undefined &&
    !s.aboutOpen && !document.querySelector('[role="dialog"]');
}

// El WebView de Tauri entrega rutas de Finder mediante eventos nativos.
export function useImageDrop(open: (path: string) => void) {
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    const target = { target: "main" };
    const subscriptions = [
      listen("tauri://drag-enter", () => setDragging(available()), target),
      listen("tauri://drag-leave", () => setDragging(false), target),
      listen<{ paths: string[] }>("tauri://drag-drop", ({ payload }) => {
        setDragging(false);
        if (!available()) return;
        if (payload.paths.length !== 1) {
          toast.error(t().drop.single, { id: "drop" });
          return;
        }
        open(payload.paths[0]);
      }, target),
    ];
    return () => { subscriptions.forEach(subscription => subscription.then(stop => stop())); };
  }, [open]);
  return dragging;
}
