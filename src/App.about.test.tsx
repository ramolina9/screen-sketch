import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { invoke, handlers } = vi.hoisted(() => ({
  invoke: vi.fn(),
  handlers: new Map<string, (e: { payload: unknown }) => void>(),
}));

vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/api/event", () => ({
  listen: (name: string, cb: (e: { payload: unknown }) => void) => {
    handlers.set(name, cb);
    return Promise.resolve(() => handlers.delete(name));
  },
}));
vi.mock("@tauri-apps/api/app", () => ({ getVersion: () => Promise.resolve("1.0.0") }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() }, Toaster: () => null }));
vi.mock("./components/Canvas", () => ({ default: () => null }));

import App from "./App";
import { useLocaleStore } from "@/i18n";
import { useEditorStore } from "@/store/useEditorStore";

beforeEach(() => {
  vi.clearAllMocks();
  handlers.clear();
  invoke.mockResolvedValue(undefined);
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }) as unknown as typeof window.matchMedia;
  useEditorStore.setState({ imageData: null, aboutOpen: false });
});

describe("App: idioma y Acerca de con el backend", () => {
  it("informa el idioma a Rust al arrancar y en cada cambio", async () => {
    render(<App />);
    await waitFor(() => expect(invoke).toHaveBeenCalledWith("set_locale", { locale: "es" }));
    act(() => useLocaleStore.getState().setPreference("pt"));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith("set_locale", { locale: "pt" }));
  });

  it("si Rust falla al recibir el idioma, no rompe", async () => {
    invoke.mockRejectedValue("boom");
    render(<App />);
    await waitFor(() => expect(invoke).toHaveBeenCalledWith("set_locale", { locale: "es" }));
  });

  it("el evento open-about abre el Acerca de", async () => {
    render(<App />);
    await waitFor(() => expect(handlers.has("open-about")).toBe(true));
    act(() => handlers.get("open-about")!({ payload: null }));
    expect(useEditorStore.getState().aboutOpen).toBe(true);
    expect(await screen.findByRole("dialog", { name: "Acerca de Screen Sketch" })).toBeInTheDocument();
  });

  it("el ítem «Acerca de Screen Sketch» del menú ⋯ abre el diálogo", async () => {
    render(<App />);
    fireEvent.pointerDown(screen.getByRole("button", { name: "Más opciones" }), { button: 0, ctrlKey: false, pointerType: "mouse" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Acerca de Screen Sketch" }));
    expect(await screen.findByRole("dialog", { name: "Acerca de Screen Sketch" })).toBeInTheDocument();
    expect(await screen.findByText("Versión 1.0.0")).toBeInTheDocument();
  });
});
