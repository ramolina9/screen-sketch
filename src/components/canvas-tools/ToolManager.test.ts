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

  it("conserva la escala exacta del fondo y no permite deshacer la captura", () => {
    const { canvas, raw } = fakeCanvas();
    const background = { scaleX: 0.46375 } as fabric.Image;
    canvas.backgroundImage = background;
    raw.toJSON.mockReturnValue({ objects: [], backgroundImage: { scaleX: 0.46 } });
    const load = vi.fn((_json: string, done: () => void) => {
      canvas.backgroundImage = "";
      done();
    });
    Object.assign(canvas, { loadFromJSON: load });
    const onHistoryChange = vi.fn();
    const tm = new ToolManager(canvas, { onHistoryChange });
    tm.clearHistory();
    tm.saveState();
    tm.undo();
    expect(load).not.toHaveBeenCalled();
    expect(onHistoryChange).toHaveBeenLastCalledWith(false, false);
    tm.saveState();
    expect(onHistoryChange).toHaveBeenLastCalledWith(true, false);
    tm.undo();
    expect(load.mock.calls[0][0]).not.toHaveProperty("backgroundImage");
    expect(canvas.backgroundImage).toBe(background);
    expect(onHistoryChange).toHaveBeenLastCalledWith(false, true);
    tm.redo();
    expect(onHistoryChange).toHaveBeenLastCalledWith(true, false);
  });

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

  it("saveState conserva la marca de ocultamiento y el modo de renderizado", () => {
    const { tm, raw } = setup([]);
    tm.saveState();
    expect(raw.toJSON).toHaveBeenCalledWith(["data", "objectCaching"]);
  });
});

describe("Pixelar: crear un área publica su rect (el texto de abajo deja de ser copiable)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("al soltar agrega la imagen marcada data.kind=pixelate y avisa el rect normalizado", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
      const data = new Uint8ClampedArray(this.width * this.height * 4);
      return { drawImage: vi.fn(), getImageData: () => ({ data }), putImageData: vi.fn() } as unknown as CanvasRenderingContext2D;
    } as unknown as typeof HTMLCanvasElement.prototype.getContext);
    const { canvas, raw: base, at } = fakeCanvas();
    const objects: fabric.Object[] = [];
    const raw = Object.assign(base, {
      toCanvasElement: vi.fn(() => Object.assign(document.createElement("canvas"), { width: 30, height: 40 })),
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

    expect(raw.toCanvasElement).toHaveBeenCalledWith(1, { left: 10, top: 20, width: 30, height: 40 });
    expect(objects).toHaveLength(1);
    expect(objects[0].data).toEqual({ kind: "pixelate" });
    expect(objects[0]).toMatchObject({ left: 10, top: 20 });
    expect(onPixelatedChange).toHaveBeenLastCalledWith([{ x: 0.1, y: 0.1, width: 0.3, height: 0.2 }]);
  });
});

describe("Recortar, numerar y ocultar", () => {
  function editor() {
    const { canvas, raw, at } = fakeCanvas();
    let objects: fabric.Object[] = [];
    raw.add.mockImplementation((o: fabric.Object) => objects.push(o));
    raw.remove.mockImplementation((o: fabric.Object) => { objects = objects.filter(item => item !== o); });
    Object.assign(canvas, {
      getWidth: () => 100, getHeight: () => 100,
      getObjects: () => objects, discardActiveObject: vi.fn(), requestRenderAll: vi.fn(),
      loadFromJSON: (_: unknown, cb: () => void) => cb(),
    });
    const onCrop = vi.fn(), onStep = vi.fn(), onPixelatedChange = vi.fn();
    const tm = new ToolManager(canvas, { onCrop, onStep, onPixelatedChange });
    tm.saveState();
    return { tm, canvas, at, onCrop, onStep, onPixelatedChange };
  }

  it("la máscara es negra y opaca incluso al dibujar en sentido inverso", () => {
    const { tm, canvas, at, onPixelatedChange } = editor();
    tm.setTool("redact", "#FFFFFF", 2);
    at(70, 50);
    tm.onMouseDown(ev(), "#FFFFFF", 2);
    at(20, 10);
    tm.onMouseUp(ev(), "#FFFFFF", 2);
    expect(canvas.getObjects()[0]).toMatchObject({
      data: { kind: "redact" }, left: 20, top: 10, width: 50, height: 40, fill: "#000000", opacity: 1,
    });
    expect(onPixelatedChange).toHaveBeenLastCalledWith([{ x: .2, y: .1, width: .5, height: .4 }]);
  });

  it("traslada anotaciones, descarta las exteriores y restaura los límites al deshacer", () => {
    const { tm, canvas, onCrop } = editor();
    canvas.add(new fabric.Rect({ left: 35, top: 40, width: 10, height: 10 }));
    canvas.add(new fabric.Rect({ left: 2, top: 1, width: 5, height: 5 }));
    const original = { x: 0, y: 0, width: 200, height: 200 };
    tm.applyCrop({ x: .25, y: .25, width: .5, height: .5 }, original, .5);
    expect(canvas.getObjects()).toHaveLength(1);
    expect(canvas.getObjects()[0]).toMatchObject({ left: 10, top: 15 });
    tm.undo();
    expect(onCrop).toHaveBeenLastCalledWith(null);
    tm.redo();
    expect(onCrop).toHaveBeenLastCalledWith({ x: 50, y: 50, width: 100, height: 100 });
  });

  it("el contador acompaña al historial y permite reiniciar la secuencia", () => {
    const { tm, canvas, onStep } = editor();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      measureText: () => ({ width: 12 }),
    } as unknown as CanvasRenderingContext2D);
    try {
      tm.setTool("step", "#FFFFFF", 2);
      tm.onMouseDown(ev(), "#FFFFFF", 2);
      tm.onMouseDown(ev(), "#FFFFFF", 2);
      expect(canvas.getObjects().map(o => o.data.number)).toEqual([1, 2]);
      tm.undo();
      expect(onStep).toHaveBeenLastCalledWith(2);
      tm.redo();
      expect(onStep).toHaveBeenLastCalledWith(3);
      tm.restartSteps();
      expect(onStep).toHaveBeenLastCalledWith(1);
    } finally {
      vi.restoreAllMocks();
    }
  });
});

it("recupera un documento editable con su recorte, pasos y rama de rehacer", () => {
  const { canvas } = fakeCanvas();
  const load = vi.fn((_data: unknown, done: () => void) => done());
  Object.assign(canvas, { loadFromJSON: load });
  const onStep = vi.fn(), onHistoryChange = vi.fn(), onCrop = vi.fn();
  const manager = new ToolManager(canvas, { onStep, onHistoryChange, onCrop });
  const crop = { x: 10, y: 40, width: 640, height: 400 };
  const mask = { type: "rect", data: { kind: "redact" } };
  const frames = [
    JSON.stringify({ objects: [], crop: null, next: 1 }),
    JSON.stringify({ objects: [mask], crop, next: 4 }),
    JSON.stringify({ objects: [mask, { type: "group" }], crop, next: 5 }),
  ];
  manager.restoreSession({ frames, index: 1, nextStep: 1 });
  expect(load.mock.calls[0][0]).toEqual({ objects: [mask] });
  expect(onCrop).toHaveBeenLastCalledWith(crop);
  expect(onHistoryChange).toHaveBeenLastCalledWith(true, true);
  expect(onStep).toHaveBeenLastCalledWith(1);
  manager.redo();
  expect(onStep).toHaveBeenLastCalledWith(5);
  manager.undo();
  manager.undo();
  expect(onCrop).toHaveBeenLastCalledWith(null);
  manager.saveState();
  expect(manager.exportSession().frames).toHaveLength(2);
  expect(frames).toHaveLength(3);
});
