import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useEditorStore } from "@/store/useEditorStore";
import type { TextLine } from "@/types";

/** Lee en segundo plano el texto de cada imagen que se carga y lo deja en el store. */
export function useImageText() {
  const imageData = useEditorStore((s) => s.imageData);
  const setText = useEditorStore((s) => s.setText);

  useEffect(() => {
    if (!imageData) return;
    // setText descarta el resultado si para entonces ya se cargó otra imagen.
    invoke<TextLine[]>("recognize_text", { base64Png: imageData.split(",")[1] })
      .then((lines) => setText(imageData, lines))
      .catch(() => setText(imageData, null));
  }, [imageData, setText]);
}
