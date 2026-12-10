import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

const { invoke, getVersion } = vi.hoisted(() => ({ invoke: vi.fn(), getVersion: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/api/app", () => ({ getVersion }));

import AboutDialog from "./AboutDialog";
import { useLocaleStore } from "@/i18n";
import { REPO_URL } from "@/lib/appInfo";

beforeEach(() => {
  vi.clearAllMocks();
  invoke.mockResolvedValue(undefined);
  getVersion.mockResolvedValue("1.0.0");
});

const renderOpen = () => render(<AboutDialog open onOpenChange={vi.fn()} />);

describe("AboutDialog", () => {
  it("muestra nombre, versión, copyright, licencia y el aviso en español", async () => {
    renderOpen();
    const dialog = await screen.findByRole("dialog", { name: "Acerca de Screen Sketch" });
    expect(within(dialog).getByText("Screen Sketch")).toBeInTheDocument();
    expect(await within(dialog).findByText("Versión 1.0.0")).toBeInTheDocument();
    expect(within(dialog).getByText("© 2026 Ricardo Molina")).toBeInTheDocument();
    expect(within(dialog).getByText("Licencia MIT")).toBeInTheDocument();
    expect(
      within(dialog).getByText("Se distribuye tal cual, sin garantías. Úsala bajo tu propia responsabilidad."),
    ).toBeInTheDocument();
  });

  it("en inglés muestra «Version», «MIT License» y el aviso traducido", async () => {
    act(() => useLocaleStore.getState().setPreference("en"));
    renderOpen();
    const dialog = await screen.findByRole("dialog", { name: "About Screen Sketch" });
    expect(await within(dialog).findByText("Version 1.0.0")).toBeInTheDocument();
    expect(within(dialog).getByText("MIT License")).toBeInTheDocument();
    expect(within(dialog).getByText(/^Provided as is, without warranty/)).toBeInTheDocument();
  });

  it("en portugués muestra «Versão» y «Licença MIT»", async () => {
    act(() => useLocaleStore.getState().setPreference("pt"));
    renderOpen();
    const dialog = await screen.findByRole("dialog", { name: "Sobre o Screen Sketch" });
    expect(await within(dialog).findByText("Versão 1.0.0")).toBeInTheDocument();
    expect(within(dialog).getByText("Licença MIT")).toBeInTheDocument();
  });

  it("«Código fuente en GitHub» abre el repo con open_url", async () => {
    renderOpen();
    fireEvent.click(await screen.findByRole("button", { name: /Código fuente en GitHub/ }));
    expect(invoke).toHaveBeenCalledWith("open_url", { url: REPO_URL });
  });

  it("«Licencias de terceros» muestra las dos secciones y el buscador filtra por nombre", async () => {
    renderOpen();
    fireEvent.click(await screen.findByRole("button", { name: "Licencias de terceros" }));
    expect(await screen.findByRole("heading", { name: /^Interfaz \(JavaScript\)/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /^Núcleo \(Rust\)/ })).toBeInTheDocument();
    expect(screen.getByText("react")).toBeInTheDocument();
    expect(screen.getByText("serde")).toBeInTheDocument();

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "FABRIC" } });
    expect(screen.getByText("fabric")).toBeInTheDocument();
    expect(screen.queryByText("react")).not.toBeInTheDocument();
    expect(screen.queryByText("serde")).not.toBeInTheDocument();
  });

  it("el texto de la licencia aparece al desplegar el paquete", async () => {
    renderOpen();
    fireEvent.click(await screen.findByRole("button", { name: "Licencias de terceros" }));
    fireEvent.change(await screen.findByRole("searchbox"), { target: { value: "fabric" } });
    const item = screen.getByText("fabric").closest("details")!;
    expect(within(item).getByText(/MIT/)).toBeInTheDocument();
    expect(within(item).queryByText(/Permission is hereby granted/)).not.toBeInTheDocument();
    item.open = true;
    fireEvent(item, new Event("toggle"));
    expect(within(item).getByText(/Permission is hereby granted/)).toBeInTheDocument();
  });

  it("«Volver» regresa a la vista principal", async () => {
    renderOpen();
    fireEvent.click(await screen.findByRole("button", { name: "Licencias de terceros" }));
    fireEvent.click(await screen.findByRole("button", { name: "Volver" }));
    expect(await screen.findByText("Licencia MIT")).toBeInTheDocument();
  });
});
