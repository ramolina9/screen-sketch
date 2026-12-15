import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import WelcomeScreen from "@/components/WelcomeScreen";
import TopBar from "@/components/TopBar";
import PropertiesPanel from "@/components/PropertiesPanel";
import ToolRail from "@/components/ToolRail";
import ShortcutsDialog from "@/components/ShortcutsDialog";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LOCALES, messagesFor, useLocaleStore, type Locale } from "@/i18n";
import { useEditorStore } from "@/store/useEditorStore";

const setLocale = (l: Locale) => act(() => useLocaleStore.getState().setPreference(l));

const welcome = () =>
  render(<WelcomeScreen onCaptureFullscreen={vi.fn()} onCaptureArea={vi.fn()} onPaste={vi.fn()} />);

const editorBar = () =>
  render(
    <TooltipProvider>
      <TopBar
        mode="editor" theme="system" onThemeChange={vi.fn()}
        onCaptureArea={vi.fn()} onCaptureFullscreen={vi.fn()} onCaptureText={vi.fn()} onPaste={vi.fn()}
        onCopy={vi.fn()} onCopyAllText={vi.fn()} onSave={vi.fn()} onClose={vi.fn()}
      />
    </TooltipProvider>,
  );

const panel = () => render(<PropertiesPanel onCopyAllText={vi.fn()} />);

beforeEach(() => {
  useEditorStore.setState({
    tool: "select", isCapturing: false, imageInfo: null,
    textStatus: "ready", textLines: [], pixelatedRects: [],
  });
});

describe("pantallas traducidas", () => {
  it("en: bienvenida, barra del editor y panel", () => {
    setLocale("en");
    welcome();
    const hint = screen.getByText(/^Shortcuts:/);
    expect(hint).toHaveTextContent(/capture area/i);
    expect(hint).toHaveTextContent(/capture text/i);
    editorBar();
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    panel();
    expect(screen.getByRole("button", { name: "Copy all text" })).toBeInTheDocument();
  });

  it("pt: bienvenida y panel", () => {
    setLocale("pt");
    welcome();
    expect(screen.getByText(/^Atalhos:/)).toHaveTextContent(/capturar área/i);
    panel();
    expect(screen.getByRole("button", { name: "Copiar todo o texto" })).toBeInTheDocument();
    expect(screen.getByText("Arraste sobre o texto para selecioná-lo")).toBeInTheDocument();
  });

  it.each(LOCALES)("%s: el diálogo de atajos muestra ⌫ para eliminar", (l) => {
    setLocale(l);
    render(<ShortcutsDialog open onOpenChange={vi.fn()} />);
    const row = screen.getByText(messagesFor(l).shortcuts.delete).closest("li")!;
    expect(row).toHaveTextContent("⌫");
  });

  it.each(LOCALES)("%s: las pantallas se renderizan sin errores", (l) => {
    setLocale(l);
    expect(() => {
      welcome();
      editorBar();
      panel();
      render(<TooltipProvider><ToolRail /></TooltipProvider>);
    }).not.toThrow();
  });

  it("con el panel y las herramientas montados, cambiar de idioma cambia los textos", () => {
    useEditorStore.setState({ tool: "arrow" });
    panel();
    render(<TooltipProvider><ToolRail /></TooltipProvider>);
    expect(screen.getByRole("heading", { name: "Flecha" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Durazno" })).toBeInTheDocument();
    setLocale("en");
    expect(screen.getByRole("heading", { name: "Arrow" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Peach" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pen" })).toBeInTheDocument();
    expect(screen.getByText("Click and drag to draw an arrow")).toBeInTheDocument();
  });
});
