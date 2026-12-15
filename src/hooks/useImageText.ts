import { useEffect } from "react";
import { recognize } from "@/lib/recognize";
import { useEditorStore } from "@/store/useEditorStore";

/** Lee en segundo plano el texto de cada imagen que se carga y lo deja en el store. */
export function useImageText() {
  const imageData = useEditorStore((s) => (s.resume ? null : (s.croppedSource ?? s.imageData)));
  const setText = useEditorStore((s) => s.setText);

  useEffect(() => {
    if (!imageData) return;
    // setText descarta el resultado si para entonces ya se cargó otra imagen.
    const controller = new AbortController();
    recognize(imageData, controller.signal)
      .then((lines) => setText(imageData, lines))
      .catch(() => {
        if (!controller.signal.aborted) setText(imageData, null);
      });
    return () => controller.abort();
  }, [imageData, setText]);
}
