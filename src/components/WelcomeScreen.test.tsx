import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import WelcomeScreen from "./WelcomeScreen";
import { useEditorStore } from "@/store/useEditorStore";

const setup = () => {
  const props = { onCaptureFullscreen: vi.fn(), onCaptureArea: vi.fn(), onPaste: vi.fn() };
  render(<WelcomeScreen {...props} />);
  return props;
};

beforeEach(() => useEditorStore.setState({ isCapturing: false }));

describe("WelcomeScreen", () => {
  it("muestra título, bajada y tres acciones", () => {
    setup();
    expect(screen.getByRole("heading", { name: "Screen Sketch" })).toBeInTheDocument();
    expect(screen.getByText("Captura, anota y comparte en segundos")).toBeInTheDocument();
    for (const n of ["Seleccionar área", "Pantalla completa", "Pegar imagen"]) {
      expect(screen.getByRole("button", { name: n })).toBeEnabled();
    }
  });

  it("clic en Seleccionar área llama onCaptureArea", () => {
    const p = setup();
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar área" }));
    expect(p.onCaptureArea).toHaveBeenCalledTimes(1);
  });

  it("muestra ⌃⇧C y ⌘V pero no ⌘⇧3", () => {
    setup();
    expect(screen.getAllByText("⌃⇧C").length).toBeGreaterThan(0);
    expect(screen.getAllByText("⌘V").length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toContain("⌘⇧3");
  });

  it("las pistas de atajos incluyen ⌃⇧T capturar texto", () => {
    setup();
    expect(screen.getByText(/⌃⇧T capturar texto/)).toBeInTheDocument();
  });

  it("al capturar deshabilita los botones y muestra Capturando…", () => {
    useEditorStore.setState({ isCapturing: true });
    setup();
    for (const n of ["Seleccionar área", "Pantalla completa", "Pegar imagen"]) {
      expect(screen.getByRole("button", { name: n })).toBeDisabled();
    }
    expect(screen.getByText("Capturando…")).toBeInTheDocument();
  });
});
