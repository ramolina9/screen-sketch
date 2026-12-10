import { describe, it, expect, beforeEach } from "vitest";
import { useEditorStore } from "@/store/useEditorStore";

const initial = useEditorStore.getState();
beforeEach(() => useEditorStore.setState(initial, true));

describe("imageInfo", () => {
  it("se fija con la imagen y el tamaño", () => {
    useEditorStore.getState().setImageData("data:image/png;base64,AAA");
    expect(useEditorStore.getState().imageInfo?.capturedAt).toBeInstanceOf(Date);
    useEditorStore.getState().setImageSize(1440, 900);
    expect(useEditorStore.getState().imageInfo).toMatchObject({ width: 1440, height: 900 });
    useEditorStore.getState().setImageData(null);
    expect(useEditorStore.getState().imageInfo).toBeNull();
  });
});

describe("texto de la imagen", () => {
  const line = { text: "Hola", x: 0.1, y: 0.1, width: 0.2, height: 0.05 };

  it("al cargar una imagen queda leyendo y limpio", () => {
    useEditorStore.setState({ textLines: [line], pixelatedRects: [{ x: 0, y: 0, width: 1, height: 1 }] });
    useEditorStore.getState().setImageData("data:image/png;base64,AAA");
    expect(useEditorStore.getState()).toMatchObject({ textStatus: "reading", textLines: [], pixelatedRects: [] });
  });

  it("setText con la imagen actual deja el texto listo", () => {
    useEditorStore.getState().setImageData("data:image/png;base64,AAA");
    useEditorStore.getState().setText("data:image/png;base64,AAA", [line]);
    expect(useEditorStore.getState()).toMatchObject({ textStatus: "ready", textLines: [line] });
  });

  it("setText con null marca error", () => {
    useEditorStore.getState().setImageData("data:image/png;base64,AAA");
    useEditorStore.getState().setText("data:image/png;base64,AAA", null);
    expect(useEditorStore.getState()).toMatchObject({ textStatus: "error", textLines: [] });
  });

  it("setText de una imagen vieja no cambia nada", () => {
    useEditorStore.getState().setImageData("data:image/png;base64,VIEJA");
    useEditorStore.getState().setImageData("data:image/png;base64,NUEVA");
    useEditorStore.getState().setText("data:image/png;base64,VIEJA", [line]);
    expect(useEditorStore.getState()).toMatchObject({ textStatus: "reading", textLines: [] });
  });

  it("setImageData(null) deja idle y limpia", () => {
    useEditorStore.getState().setImageData("data:image/png;base64,AAA");
    useEditorStore.getState().setText("data:image/png;base64,AAA", [line]);
    useEditorStore.getState().setPixelatedRects([{ x: 0, y: 0, width: 0.5, height: 0.5 }]);
    useEditorStore.getState().setImageData(null);
    expect(useEditorStore.getState()).toMatchObject({ textStatus: "idle", textLines: [], pixelatedRects: [] });
  });

  it("setPixelatedRects guarda los rects", () => {
    const r = [{ x: 0.1, y: 0.2, width: 0.3, height: 0.4 }];
    useEditorStore.getState().setPixelatedRects(r);
    expect(useEditorStore.getState().pixelatedRects).toEqual(r);
  });
});

describe("recargar la misma imagen", () => {
  it("no borra los pixelados ni el texto ya leído", () => {
    const line = { text: "Hola", x: 0.1, y: 0.1, width: 0.2, height: 0.05 };
    const rects = [{ x: 0, y: 0, width: 0.5, height: 0.5 }];
    useEditorStore.getState().setImageData("data:image/png;base64,AAA");
    useEditorStore.getState().setPixelatedRects(rects);
    useEditorStore.getState().setText("data:image/png;base64,AAA", [line]);
    useEditorStore.getState().setImageData("data:image/png;base64,AAA");
    expect(useEditorStore.getState()).toMatchObject({ textStatus: "ready", textLines: [line], pixelatedRects: rects });
  });

  it("pegar la misma imagen antes de que termine la lectura no pierde los pixelados", () => {
    const rects = [{ x: 0, y: 0, width: 0.5, height: 0.5 }];
    useEditorStore.getState().setImageData("data:image/png;base64,AAA");
    useEditorStore.getState().setPixelatedRects(rects);
    useEditorStore.getState().setImageData("data:image/png;base64,AAA");
    expect(useEditorStore.getState()).toMatchObject({ textStatus: "reading", pixelatedRects: rects });
  });
});
