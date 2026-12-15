import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react";

const { invoke, save, toast, events } = vi.hoisted(() => ({
  invoke: vi.fn(),
  events: new Map<string, (event: { payload: unknown }) => void>(),
  save: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/api/event", () => ({
  listen: (event: string, handler: (event: { payload: unknown }) => void) => {
    events.set(event, handler);
    return Promise.resolve(() => events.delete(event));
  },
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save }));
vi.mock("sonner", () => ({ toast, Toaster: () => null }));
vi.mock("./components/Canvas", () => ({ default: () => null }));

import App from "./App";
import { useLocaleStore } from "@/i18n";
import { useEditorStore } from "@/store/useEditorStore";

const withImage = () => {
  useEditorStore.setState({ imageData: "data:image/png;base64,AAA" });
  useEditorStore.getState().setExportCanvasFn(() => "data:image/png;base64,AAA");
};

beforeEach(() => {
  vi.clearAllMocks();
  events.clear();
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }) as unknown as typeof window.matchMedia;
  useEditorStore.setState({ imageData: null, exportCanvasFn: null, isCapturing: false, pendingImage: undefined, snapshot: "", savedSnapshot: "" });
});

describe("App: avisos", () => {
  it("pegar sin imagen avisa", async () => {
    invoke.mockRejectedValue("no_image");
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Pegar imagen" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No hay imagen en el portapapeles", { id: "paste" }));
  });

  it("captura cancelada no avisa", async () => {
    invoke.mockRejectedValue("capture_cancelled");
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar área" }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith("capture_area"));
    await waitFor(() => expect(useEditorStore.getState().isCapturing).toBe(false));
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("copiar avisa", async () => {
    invoke.mockResolvedValue(undefined);
    withImage();
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Copiar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Copiado al portapapeles"));
  });

  it("guardar avisa con el nombre del archivo", async () => {
    invoke.mockResolvedValue(undefined);
    save.mockResolvedValue("/tmp/a/captura-1.png");
    withImage();
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Guardado en captura-1.png"));
  });

  it("guardar sugiere nombre del idioma y filtro traducido", async () => {
    invoke.mockResolvedValue(undefined);
    save.mockResolvedValue(null);
    useLocaleStore.getState().setPreference("en");
    withImage();
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /Save|Guardar/ }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const opts = save.mock.calls[0][0];
    expect(opts.defaultPath).toMatch(/^~\/Desktop\/capture-\d+\.png$/);
    expect(opts.filters).toEqual([{ name: "PNG image", extensions: ["png"] }]);
  });

  it("guardar cancelado no avisa", async () => {
    save.mockResolvedValue(null);
    withImage();
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  describe("⌘⇧C (copiar todo el texto)", () => {
    const pressCopyAll = () => fireEvent.keyDown(window, { key: "C", metaKey: true, shiftKey: true });

    beforeEach(() => {
      // El OCR de fondo no termina: el estado del texto es el que pone cada test.
      invoke.mockImplementation(() => new Promise(() => {}));
      withImage();
    });

    it("mientras lee avisa «Todavía se está leyendo el texto»", async () => {
      useEditorStore.setState({ textStatus: "reading", textLines: [], pixelatedRects: [] });
      render(<App />);
      pressCopyAll();
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Todavía se está leyendo el texto", { id: "copyText" }));
      expect(toast.success).not.toHaveBeenCalled();
    });

    it("con error de lectura avisa «No hay texto para copiar»", async () => {
      useEditorStore.setState({ textStatus: "error", textLines: [], pixelatedRects: [] });
      render(<App />);
      pressCopyAll();
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No hay texto para copiar", { id: "copyText" }));
    });

    it("sin texto visible (todo pixelado) avisa «No hay texto para copiar»", async () => {
      useEditorStore.setState({
        textStatus: "ready",
        textLines: [{ text: "Secreto", x: 0.1, y: 0.1, width: 0.2, height: 0.05 }],
        pixelatedRects: [{ x: 0, y: 0, width: 1, height: 1 }],
      });
      render(<App />);
      pressCopyAll();
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No hay texto para copiar", { id: "copyText" }));
    });

    it("con texto copia y avisa la cantidad de filas", async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
      useEditorStore.setState({
        textStatus: "ready",
        pixelatedRects: [],
        textLines: [
          { text: "Nombre", x: 0.1, y: 0.1, width: 0.2, height: 0.05 },
          { text: "Total", x: 0.6, y: 0.1, width: 0.2, height: 0.05 },
        ],
      });
      render(<App />);
      pressCopyAll();
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Texto copiado (1 línea)"));
      expect(writeText).toHaveBeenCalledWith("Nombre\tTotal");
    });
  });
});

describe("App: proteger las anotaciones al reemplazar una captura", () => {
  const current = "data:image/png;base64,AAA";
  const next = "data:image/png;base64,BBB";
  const capture = () => fireEvent.click(screen.getByRole("button", { name: "Capturar área" }));
  const paste = () => fireEvent.keyDown(window, { key: "v", metaKey: true });
  beforeEach(() => {
    withImage();
    useEditorStore.setState({ snapshot: "edited", savedSnapshot: "original", pendingImage: undefined, saving: false });
    invoke.mockImplementation((cmd) => cmd === "recognize_text" ? new Promise(() => {}) : Promise.resolve("BBB"));
    render(<App />);
  });

  it("cancelar conserva el trabajo, descartar aplica la imagen pendiente", async () => {
    capture();
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar" }));
    expect(useEditorStore.getState().imageData).toBe(current);
    paste();
    fireEvent.click(await screen.findByRole("button", { name: "Descartar" }));
    expect(useEditorStore.getState().imageData).toBe(next);
  });

  it("cancelar el diálogo de archivo o fallar la escritura no descarta la imagen", async () => {
    save.mockResolvedValueOnce(null).mockResolvedValueOnce("/tmp/a.png");
    paste();
    const dialog = await screen.findByRole("dialog");
    const button = within(dialog).getByRole("button", { name: "Guardar" });
    fireEvent.click(button);
    await waitFor(() => expect(button).toBeEnabled());
    expect(useEditorStore.getState().imageData).toBe(current);
    invoke.mockRejectedValueOnce("write_failed");
    fireEvent.click(button);
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(useEditorStore.getState().imageData).toBe(current);
    expect(useEditorStore.getState().pendingImage).toBe(next);
  });

  it("guarda el PNG anterior antes de abrir el siguiente", async () => {
    save.mockResolvedValue("/tmp/a.png");
    capture();
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(useEditorStore.getState().imageData).toBe(next));
    expect(invoke).toHaveBeenCalledWith("save_image", { path: "/tmp/a.png", base64Data: "AAA" });
  });

  it("ignora un segundo pegado mientras espera la primera imagen", async () => {
    paste();
    paste();
    await screen.findByRole("dialog");
    expect(invoke.mock.calls.filter(([cmd]) => cmd === "paste_from_clipboard")).toHaveLength(1);
  });
});

describe("App: imágenes de Finder y temporizador", () => {
  const drag = (type: string, paths: string[] = []) =>
    act(() => events.get("tauri://drag-" + type)!({ payload: { paths } }));

  beforeEach(() => {
    invoke.mockImplementation(async (cmd) => cmd === "import_image" ? "IMG" : []);
  });

  it("muestra y retira la indicación de soltar sin abrir el archivo", () => {
    render(<App />);
    drag("enter");
    expect(screen.getByText("Suelta para abrir la imagen")).toBeInTheDocument();
    drag("leave");
    expect(screen.queryByText("Suelta para abrir la imagen")).not.toBeInTheDocument();
    expect(invoke).not.toHaveBeenCalledWith("import_image", expect.anything());
  });

  it("abre una imagen desde la bienvenida y solicita su OCR", async () => {
    render(<App />);
    drag("drop", ["/tmp/mi foto.HEIC"]);
    await waitFor(() => expect(invoke).toHaveBeenCalledWith("recognize_text", { base64Png: "IMG" }));
    expect(invoke).toHaveBeenCalledWith("import_image", { path: "/tmp/mi foto.HEIC" });
    expect(useEditorStore.getState().imageData).toBe("data:image/png;base64,IMG");
  });

  it("descarta varios archivos y conserva la imagen si falla la conversión", async () => {
    withImage();
    render(<App />);
    drag("drop", ["a.png", "b.png"]);
    expect(toast.error).toHaveBeenCalledWith("Suelta una sola imagen por vez", { id: "drop" });
    expect(invoke).not.toHaveBeenCalledWith("import_image", expect.anything());
    invoke.mockRejectedValueOnce("invalid_image");
    drag("drop", ["broken.png"]);
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(2));
    expect(useEditorStore.getState().imageData).toBe("data:image/png;base64,AAA");
    expect(useEditorStore.getState().isCapturing).toBe(false);
  });

  it("cancelar el reemplazo por arrastre conserva las anotaciones", async () => {
    withImage();
    useEditorStore.setState({ snapshot: "step" });
    render(<App />);
    drag("drop", ["nuevo.jpg"]);
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar" }));
    expect(useEditorStore.getState()).toMatchObject({
      imageData: "data:image/png;base64,AAA", snapshot: "step", pendingImage: undefined,
    });
  });

  it.each([
    [3, "Capturar área", true],
    [5, "Pantalla completa", false],
    [10, "Pantalla completa", false],
  ] as const)("envía %i segundos y permite cancelar sin avisos de error", async (seconds, mode, interactive) => {
    invoke.mockRejectedValue("capture_cancelled");
    render(<App />);
    const timer = screen.getByRole("button", { name: "Temporizador" });
    fireEvent.pointerDown(timer, { button: 0, ctrlKey: false, pointerType: "mouse" });
    fireEvent.click(await screen.findByRole("menuitemradio", { name: seconds + " s" }));
    fireEvent.click(screen.getByRole("menuitem", { name: mode }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith("capture_timed", { interactive, seconds }));
    await waitFor(() => expect(timer).toBeEnabled());
    expect(toast.error).not.toHaveBeenCalled();
  });
});
