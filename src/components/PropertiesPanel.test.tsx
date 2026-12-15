import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import PropertiesPanel from "./PropertiesPanel";
import { useEditorStore } from "@/store/useEditorStore";
import { toolHint } from "@/types";

beforeEach(() => {
  useEditorStore.setState({ tool: "arrow", color: "#F18E85", strokeWidth: 3.5, textLines: [], textStatus: "idle", pixelatedRects: [] });
});

describe("PropertiesPanel", () => {
  it("muestra nombre, color, grosor, pista y atajo para la flecha", () => {
    render(<PropertiesPanel onCopyAllText={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Flecha" })).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Color" })).getAllByRole("button")).toHaveLength(10);
    expect(within(screen.getByRole("radiogroup", { name: "Grosor" })).getAllByRole("radio")).toHaveLength(4);
    expect(screen.getByText(toolHint("arrow"))).toBeInTheDocument();
    expect(screen.getByText("Atajo")).toBeInTheDocument();
    expect(screen.getByText("A")).toBeInTheDocument();
  });

  it("cambia el color al hacer clic en una muestra", () => {
    render(<PropertiesPanel onCopyAllText={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Celeste" }));
    expect(useEditorStore.getState().color).toBe("#87C9E4");
  });

  it("cambia el grosor al elegir una opción", () => {
    render(<PropertiesPanel onCopyAllText={vi.fn()} />);
    fireEvent.click(screen.getByRole("radio", { name: "Grosor 6 px" }));
    expect(useEditorStore.getState().strokeWidth).toBe(6);
  });

  it("marca el color activo con aria-pressed", () => {
    render(<PropertiesPanel onCopyAllText={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Coral" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Celeste" })).toHaveAttribute("aria-pressed", "false");
  });

  it("resaltado: color sin grosor", () => {
    useEditorStore.setState({ tool: "highlight" });
    render(<PropertiesPanel onCopyAllText={vi.fn()} />);
    expect(screen.getByRole("group", { name: "Color" })).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "Grosor" })).not.toBeInTheDocument();
  });

  it("el contorno se guarda por herramienta", () => {
    render(<PropertiesPanel onCopyAllText={vi.fn()} />);
    const toggle = () => screen.getByRole("button", {name:"Contorno blanco"});
    expect(toggle()).toHaveAttribute("aria-pressed","true");
    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute("aria-pressed","false");
    expect(screen.getByRole("button",{name:"Paleta de colores"})).toBeInTheDocument();
    fireEvent.click(toggle());
  });

  it("pixelar: tamaño, pista y atajo", () => {
    useEditorStore.setState({ tool: "pixelate" });
    render(<PropertiesPanel onCopyAllText={vi.fn()} />);
    expect(screen.queryByRole("group", { name: "Color" })).not.toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "Grosor" })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", {name:"Tamaño del píxel"})).toHaveValue("6");
    expect(screen.getByText(toolHint("pixelate"))).toBeInTheDocument();
  });

  describe("sección Texto (Seleccionar)", () => {
    const line = (text: string, y: number) => ({ text, x: 0.1, y, width: 0.2, height: 0.05 });
    const copyButton = () => screen.getByRole("button", { name: "Copiar todo el texto" });

    beforeEach(() => useEditorStore.setState({ tool: "select" }));

    it("mientras lee: «Leyendo texto…» y el botón deshabilitado", () => {
      useEditorStore.setState({ textStatus: "reading" });
      render(<PropertiesPanel onCopyAllText={vi.fn()} />);
      expect(screen.getByRole("heading", { name: "Texto" })).toBeInTheDocument();
      expect(screen.getByText("Leyendo texto…")).toBeInTheDocument();
      expect(copyButton()).toBeDisabled();
      expect(screen.getByText("Arrastra sobre el texto para marcarlo")).toBeInTheDocument();
    });

    it("con 3 líneas visibles: «3 líneas detectadas» y el botón copia", () => {
      const onCopyAllText = vi.fn();
      useEditorStore.setState({
        textStatus: "ready",
        textLines: [line("a", 0.1), line("b", 0.3), line("c", 0.5), line("oculta", 0.7)],
        pixelatedRects: [{ x: 0.1, y: 0.7, width: 0.1, height: 0.05 }],
      });
      render(<PropertiesPanel onCopyAllText={onCopyAllText} />);
      expect(screen.getByText("3 líneas detectadas")).toBeInTheDocument();
      fireEvent.click(copyButton());
      expect(onCopyAllText).toHaveBeenCalledTimes(1);
    });

    it("cuenta filas: dos líneas en la misma fila son «1 línea detectada»", () => {
      useEditorStore.setState({
        textStatus: "ready",
        pixelatedRects: [],
        textLines: [line("Nombre", 0.1), { text: "Total", x: 0.6, y: 0.1, width: 0.2, height: 0.05 }],
      });
      render(<PropertiesPanel onCopyAllText={vi.fn()} />);
      expect(screen.getByText("1 línea detectada")).toBeInTheDocument();
    });

    it("con 1 línea: «1 línea detectada»", () => {
      useEditorStore.setState({ textStatus: "ready", textLines: [line("a", 0.1)] });
      render(<PropertiesPanel onCopyAllText={vi.fn()} />);
      expect(screen.getByText("1 línea detectada")).toBeInTheDocument();
    });

    it("sin líneas: «No se encontró texto» y el botón deshabilitado", () => {
      useEditorStore.setState({ textStatus: "ready", textLines: [] });
      render(<PropertiesPanel onCopyAllText={vi.fn()} />);
      expect(screen.getByText("No se encontró texto")).toBeInTheDocument();
      expect(copyButton()).toBeDisabled();
    });

    it("con todas las líneas pixeladas: «No se encontró texto»", () => {
      useEditorStore.setState({
        textStatus: "ready",
        textLines: [line("oculta", 0.7)],
        pixelatedRects: [{ x: 0, y: 0, width: 1, height: 1 }],
      });
      render(<PropertiesPanel onCopyAllText={vi.fn()} />);
      expect(screen.getByText("No se encontró texto")).toBeInTheDocument();
      expect(copyButton()).toBeDisabled();
    });

    it("con error: «No se pudo leer el texto» y el botón deshabilitado", () => {
      useEditorStore.setState({ textStatus: "error" });
      render(<PropertiesPanel onCopyAllText={vi.fn()} />);
      expect(screen.getByText("No se pudo leer el texto")).toBeInTheDocument();
      expect(copyButton()).toBeDisabled();
    });

    it("con otra herramienta la sección no está", () => {
      useEditorStore.setState({ tool: "arrow", textStatus: "ready", textLines: [line("a", 0.1)] });
      render(<PropertiesPanel onCopyAllText={vi.fn()} />);
      expect(screen.queryByRole("heading", { name: "Texto" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Copiar todo el texto" })).not.toBeInTheDocument();
    });
  });
});
