import { describe, it, expect, vi, afterEach } from "vitest";
import { fabric } from "fabric";
import { ToolManager } from "./ToolManager";

function fakeCanvas() {
  let pointer = { x: 0, y: 0 };
  const canvas = {
    selection: false,
    isDrawingMode: false,
    on: vi.fn(),
    off: vi.fn(),
    add: vi.fn(),
    remove: vi.fn(),
    renderAll: vi.fn(),
    forEachObject: vi.fn(),
    toJSON: vi.fn(() => ({})),
    getPointer: vi.fn(() => pointer),
    setActiveObject: vi.fn(),
  };
  const at = (x: number, y: number) => { pointer = { x, y }; };
  return { canvas: canvas as unknown as fabric.Canvas, raw: canvas, at };
}

const ev = (target?: object) => ({ e: {}, target }) as unknown as fabric.IEvent<Event>;

describe("ToolManager: arrastrar una anotación existente no dibuja otra", () => {
  for (const tool of ["rect", "highlight", "arrow"] as const) {
    it(`${tool}: arrastrar sobre una anotación (o sus controles) solo la ajusta`, () => {
      const { canvas, raw, at } = fakeCanvas();
      const tm = new ToolManager(canvas);
      tm.setTool(tool, "#EF4444", 4);
      const existing = { type: "rect" };

      at(10, 10);
      tm.onMouseDown(ev(existing), "#EF4444", 4);
      at(120, 90);
      tm.onMouseMove(ev(existing), "#EF4444", 4);
      tm.onMouseUp(ev(existing), "#EF4444", 4);

      expect(raw.add).not.toHaveBeenCalled();
    });

    it(`${tool}: arrastrar sobre la imagen sigue dibujando una anotación nueva`, () => {
      const { canvas, raw, at } = fakeCanvas();
      const tm = new ToolManager(canvas);
      tm.setTool(tool, "#EF4444", 4);

      at(10, 10);
      tm.onMouseDown(ev(), "#EF4444", 4);
      at(120, 90);
      tm.onMouseMove(ev(), "#EF4444", 4);
      raw.add.mockClear();
      tm.onMouseUp(ev(), "#EF4444", 4);

      expect(raw.add).toHaveBeenCalledTimes(1);
    });
  }

  it("text: hacer clic sobre un texto existente no crea otro", () => {
    const { canvas, raw } = fakeCanvas();
    const tm = new ToolManager(canvas);
    tm.setTool("text", "#EF4444", 4);
    tm.onMouseDown(ev({ type: "i-text" }), "#EF4444", 4);
    expect(raw.add).not.toHaveBeenCalled();
  });
});

describe("Herramientas: el borde mantiene el grosor al estirar", () => {
  const draw = (tool: "rect" | "arrow") => {
    const { canvas, raw, at } = fakeCanvas();
    const tm = new ToolManager(canvas);
    tm.setTool(tool, "#EF4444", 4);
    at(10, 10);
    tm.onMouseDown(ev(), "#EF4444", 4);
    at(120, 90);
    raw.add.mockClear();
    tm.onMouseUp(ev(), "#EF4444", 4);
    return raw.add.mock.calls[0][0] as fabric.Object;
  };

  it("recuadro: strokeUniform", () => {
    expect(draw("rect").strokeUniform).toBe(true);
  });

  it("flecha: cada trazo del grupo tiene strokeUniform", () => {
    const group = draw("arrow") as fabric.Group;
    const paths = group.getObjects();
    expect(paths.length).toBeGreaterThan(0);
    for (const p of paths) expect(p.strokeUniform).toBe(true);
  });

  it("lápiz: el trazo dibujado queda con strokeUniform", () => {
    const { canvas, raw } = fakeCanvas();
    const tm = new ToolManager(canvas);
    tm.setTool("pen", "#EF4444", 4);
    const handler = raw.on.mock.calls.filter((c) => c[0] === "path:created").at(-1)?.[1];
    const path = { set: vi.fn() };
    handler?.({ path });
    expect(path.set).toHaveBeenCalledWith(expect.objectContaining({ strokeUniform: true }));
  });
});

describe("Recuadro: al estirarlo conserva las esquinas", () => {
  it("convierte la escala en ancho y alto, sin escalar el radio", () => {
    const { canvas, raw } = fakeCanvas();
    new ToolManager(canvas);
    const handler = raw.on.mock.calls.find((c) => c[0] === "object:scaling")?.[1];
    const rect = new fabric.Rect({ width: 50, height: 30, rx: 3, ry: 3, scaleX: 5, scaleY: 2 });
    handler?.({ target: rect });
    expect(rect.width).toBe(250);
    expect(rect.height).toBe(60);
    expect(rect.scaleX).toBe(1);
    expect(rect.scaleY).toBe(1);
    expect(rect.rx).toBe(3);
  });
});

describe("ToolManager: áreas pixeladas", () => {
  const pixelado = () => ({
    data: { kind: "pixelate" },
    getBoundingRect: vi.fn(() => ({ left: 10, top: 20, width: 30, height: 40 })),
  });
  const otra = () => ({
    getBoundingRect: vi.fn(() => ({ left: 0, top: 0, width: 50, height: 50 })),
  });

  const setup = (objects: object[]) => {
    const { canvas, raw: base } = fakeCanvas();
    const raw = Object.assign(base, {
      getObjects: vi.fn(() => objects),
      getWidth: vi.fn(() => 100),
      getHeight: vi.fn(() => 200),
      loadFromJSON: vi.fn((_json: string, cb: () => void) => cb()),
    });
    const onPixelatedChange = vi.fn();
    const tm = new ToolManager(canvas, { onPixelatedChange });
    const handler = (name: string) => raw.on.mock.calls.find((c) => c[0] === name)?.[1];
    return { tm, raw, onPixelatedChange, handler };
  };

  const esperado = [{ x: 0.1, y: 0.1, width: 0.3, height: 0.2 }];

  for (const evento of ["object:removed", "object:modified"]) {
    it(`${evento}: avisa los rects pixelados normalizados al lienzo`, () => {
      const { onPixelatedChange, handler } = setup([pixelado(), otra()]);
      handler(evento)?.({});
      expect(onPixelatedChange).toHaveBeenLastCalledWith(esperado);
    });
  }

  it("undo y redo avisan los rects", () => {
    const { tm, onPixelatedChange } = setup([pixelado()]);
    tm.saveState();
    tm.saveState();
    onPixelatedChange.mockClear();
    tm.undo();
    expect(onPixelatedChange).toHaveBeenLastCalledWith(esperado);
    onPixelatedChange.mockClear();
    tm.redo();
    expect(onPixelatedChange).toHaveBeenLastCalledWith(esperado);
  });

  it("undo no publica [] mientras se reconstruye el lienzo", () => {
    const { tm, raw, onPixelatedChange, handler } = setup([pixelado()]);
    let objects: object[] = [pixelado()];
    raw.getObjects.mockImplementation(() => objects);
    raw.loadFromJSON.mockImplementation((_json: string, cb: () => void) => {
      // loadFromJSON vacía el lienzo (object:removed) y reconstruye los objetos antes del callback.
      objects = [];
      handler("object:removed")?.({});
      objects = [pixelado()];
      cb();
    });
    tm.saveState();
    tm.saveState();
    onPixelatedChange.mockClear();
    tm.undo();
    expect(onPixelatedChange.mock.calls).toEqual([[esperado]]);
  });

  it("saveState guarda la marca data en el historial", () => {
    const { tm, raw } = setup([]);
    tm.saveState();
    expect(raw.toJSON).toHaveBeenCalledWith(["data"]);
  });
});

describe("Pixelar: crear un área publica su rect (el texto de abajo deja de ser copiable)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("al soltar agrega la imagen marcada data.kind=pixelate y avisa el rect normalizado", () => {
    // jsdom no decodifica imágenes ni tiene canvas 2D: se simulan la carga y el contexto.
    vi.stubGlobal("Image", class {
      onload: (() => void) | null = null;
      set src(_v: string) { this.onload?.(); }
    });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
      const data = new Uint8ClampedArray(this.width * this.height * 4);
      return { drawImage: vi.fn(), getImageData: () => ({ data }), putImageData: vi.fn() } as unknown as CanvasRenderingContext2D;
    } as unknown as typeof HTMLCanvasElement.prototype.getContext);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,PIX");
    // El resultado de fromURL: un objeto de 30×40 (el tamaño del área), sin borde.
    const fromURL = vi.spyOn(fabric.Image, "fromURL").mockImplementation(((_url: string, cb: (img: fabric.Image) => void) => {
      cb(new fabric.Rect({ width: 30, height: 40, strokeWidth: 0 }) as unknown as fabric.Image);
    }) as unknown as typeof fabric.Image.fromURL);

    const { canvas, raw: base, at } = fakeCanvas();
    const objects: fabric.Object[] = [];
    const raw = Object.assign(base, {
      toDataURL: vi.fn(() => "data:image/png;base64,FULL"),
      getObjects: vi.fn(() => objects),
      getWidth: vi.fn(() => 100),
      getHeight: vi.fn(() => 200),
    });
    raw.add.mockImplementation((o: fabric.Object) => { objects.push(o); });
    raw.remove.mockImplementation((o: fabric.Object) => { objects.splice(objects.indexOf(o), 1); });
    const onPixelatedChange = vi.fn();
    const tm = new ToolManager(canvas, { onPixelatedChange });
    tm.setTool("pixelate", "#EF4444", 4);

    at(10, 20);
    tm.onMouseDown(ev(), "#EF4444", 4);
    at(40, 60);
    tm.onMouseMove(ev(), "#EF4444", 4);
    tm.onMouseUp(ev(), "#EF4444", 4);

    expect(fromURL).toHaveBeenCalledTimes(1);
    expect(objects).toHaveLength(1);
    expect(objects[0].data).toEqual({ kind: "pixelate" });
    expect(objects[0]).toMatchObject({ left: 10, top: 20 });
    expect(onPixelatedChange).toHaveBeenLastCalledWith([{ x: 0.1, y: 0.1, width: 0.3, height: 0.2 }]);
  });
});
