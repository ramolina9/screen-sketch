import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import TopBar from "./TopBar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useEditorStore } from "@/store/useEditorStore";
import { useLocaleStore } from "@/i18n";

beforeEach(() => {
  useEditorStore.setState({
    imageInfo: { width: 100, height: 50, capturedAt: new Date("2026-12-09T10:00:00") } as never,
    isCapturing: false,
    textStatus: "ready",
    textLines: [{ text: "Hola", x: 0.1, y: 0.1, width: 0.2, height: 0.05 }],
    pixelatedRects: [],
  });
});

describe("TopBar", () => {
  it("abre el diálogo de atajos desde el menú ⋯", async () => {
    render(
      <TooltipProvider>
      <TopBar
        mode="editor" theme="system" onThemeChange={vi.fn()}
        onCaptureArea={vi.fn()} onCaptureFullscreen={vi.fn()} onCaptureText={vi.fn()} onPaste={vi.fn()}
        onCopy={vi.fn()} onCopyAllText={vi.fn()} onSave={vi.fn()} onClose={vi.fn()}
      />
      </TooltipProvider>,
    );
    const trigger = screen.getByRole("button", { name: "Más opciones" });
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: "mouse" });
    const item = await screen.findByRole("menuitem", { name: "Atajos de teclado…" });
    fireEvent.click(item);
    const dialog = await screen.findByRole("dialog", { name: "Atajos de teclado" });
    expect(within(dialog).getByText("Guardar")).toBeInTheDocument();
    expect(within(dialog).getByText("⌘S")).toBeInTheDocument();
  });

  it("«Capturar texto» del menú ▾ llama onCaptureText y muestra ⌃⇧T", async () => {
    const onCaptureText = vi.fn();
    render(
      <TooltipProvider>
      <TopBar
        mode="editor" theme="system" onThemeChange={vi.fn()}
        onCaptureArea={vi.fn()} onCaptureFullscreen={vi.fn()} onCaptureText={onCaptureText} onPaste={vi.fn()}
        onCopy={vi.fn()} onCopyAllText={vi.fn()} onSave={vi.fn()} onClose={vi.fn()}
      />
      </TooltipProvider>,
    );
    const trigger = screen.getByRole("button", { name: "Más opciones de captura" });
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: "mouse" });
    const item = await screen.findByRole("menuitem", { name: /Capturar texto/ });
    expect(within(item).getByText("⌃⇧T")).toBeInTheDocument();
    fireEvent.click(item);
    expect(onCaptureText).toHaveBeenCalledTimes(1);
  });

  it("el diálogo de atajos lista «Capturar texto (global)»", async () => {
    render(
      <TooltipProvider>
      <TopBar
        mode="editor" theme="system" onThemeChange={vi.fn()}
        onCaptureArea={vi.fn()} onCaptureFullscreen={vi.fn()} onCaptureText={vi.fn()} onPaste={vi.fn()}
        onCopy={vi.fn()} onCopyAllText={vi.fn()} onSave={vi.fn()} onClose={vi.fn()}
      />
      </TooltipProvider>,
    );
    fireEvent.pointerDown(screen.getByRole("button", { name: "Más opciones" }), { button: 0, ctrlKey: false, pointerType: "mouse" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Atajos de teclado…" }));
    const dialog = await screen.findByRole("dialog", { name: "Atajos de teclado" });
    expect(within(dialog).getByText("Capturar texto (global)")).toBeInTheDocument();
    expect(within(dialog).getByText("⌃⇧T")).toBeInTheDocument();
  });

  it("el menú ⋯ tiene «Copiar todo el texto» con ⌘⇧C y llama al handler", async () => {
    const onCopyAllText = vi.fn();
    render(
      <TooltipProvider>
      <TopBar
        mode="editor" theme="system" onThemeChange={vi.fn()}
        onCaptureArea={vi.fn()} onCaptureFullscreen={vi.fn()} onCaptureText={vi.fn()} onPaste={vi.fn()}
        onCopy={vi.fn()} onCopyAllText={onCopyAllText} onSave={vi.fn()} onClose={vi.fn()}
      />
      </TooltipProvider>,
    );
    fireEvent.pointerDown(screen.getByRole("button", { name: "Más opciones" }), { button: 0, ctrlKey: false, pointerType: "mouse" });
    const item = await screen.findByRole("menuitem", { name: /Copiar todo el texto/ });
    expect(within(item).getByText("⌘⇧C")).toBeInTheDocument();
    fireEvent.click(item);
    expect(onCopyAllText).toHaveBeenCalledTimes(1);
  });

  it("el diálogo de atajos lista «Copiar todo el texto» ⌘⇧C", async () => {
    render(
      <TooltipProvider>
      <TopBar
        mode="editor" theme="system" onThemeChange={vi.fn()}
        onCaptureArea={vi.fn()} onCaptureFullscreen={vi.fn()} onCaptureText={vi.fn()} onPaste={vi.fn()}
        onCopy={vi.fn()} onCopyAllText={vi.fn()} onSave={vi.fn()} onClose={vi.fn()}
      />
      </TooltipProvider>,
    );
    fireEvent.pointerDown(screen.getByRole("button", { name: "Más opciones" }), { button: 0, ctrlKey: false, pointerType: "mouse" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Atajos de teclado…" }));
    const dialog = await screen.findByRole("dialog", { name: "Atajos de teclado" });
    expect(within(dialog).getByText("Copiar todo el texto")).toBeInTheDocument();
    expect(within(dialog).getByText("⌘⇧C")).toBeInTheDocument();
  });

  it("el menú ⋯ tiene «Idioma» con Sistema, Español, English y Português", async () => {
    renderEditorTopBar();
    openMoreMenu();
    expect(await screen.findByText("Idioma")).toBeInTheDocument();
    const radios = screen.getAllByRole("menuitemradio").map((r) => r.textContent);
    expect(radios).toEqual(expect.arrayContaining(["Español", "English", "Português"]));
    expect(radios.filter((t) => t === "Sistema")).toHaveLength(2); // Tema + Idioma
    expect(screen.getByRole("menuitemradio", { name: "Español" })).toBeChecked();
  });

  it("el menú ⋯ de la bienvenida tiene «Acerca de Screen Sketch» y lo abre", async () => {
    useEditorStore.setState({ aboutOpen: false });
    render(
      <TooltipProvider>
        <TopBar
          mode="welcome" theme="system" onThemeChange={vi.fn()}
          onCaptureArea={vi.fn()} onCaptureFullscreen={vi.fn()} onCaptureText={vi.fn()} onPaste={vi.fn()}
          onCopy={vi.fn()} onCopyAllText={vi.fn()} onSave={vi.fn()} onClose={vi.fn()}
        />
      </TooltipProvider>,
    );
    openMoreMenu();
    fireEvent.click(await screen.findByRole("menuitem", { name: "Acerca de Screen Sketch" }));
    expect(useEditorStore.getState().aboutOpen).toBe(true);
  });

  it("elegir «English» traduce el menú sin tocar el editor", async () => {
    useEditorStore.setState({ imageData: "data:image/png;base64,AAAA", tool: "rect" } as never);
    renderEditorTopBar();
    openMoreMenu();
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "English" }));
    expect(useLocaleStore.getState().preference).toBe("en");
    openMoreMenu();
    expect(await screen.findByText("Theme")).toBeInTheDocument();
    expect(screen.getByText("Language")).toBeInTheDocument();
    expect(useEditorStore.getState().imageData).toBe("data:image/png;base64,AAAA");
    expect(useEditorStore.getState().tool).toBe("rect");
  });
});

function renderEditorTopBar() {
  render(
    <TooltipProvider>
      <TopBar
        mode="editor" theme="system" onThemeChange={vi.fn()}
        onCaptureArea={vi.fn()} onCaptureFullscreen={vi.fn()} onCaptureText={vi.fn()} onPaste={vi.fn()}
        onCopy={vi.fn()} onCopyAllText={vi.fn()} onSave={vi.fn()} onClose={vi.fn()}
      />
    </TooltipProvider>,
  );
}

function openMoreMenu() {
  const trigger = screen.getByRole("button", { name: /Más opciones$|More options$/ });
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: "mouse" });
}
