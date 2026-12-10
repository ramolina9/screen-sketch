import { useCallback, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { save } from "@tauri-apps/plugin-dialog";
import EditorLayout from "./components/EditorLayout";
import TopBar from "./components/TopBar";
import AboutDialog from "./components/AboutDialog";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { t, useLocaleStore } from "@/i18n";
import { suggestedFileName } from "@/lib/captureTitle";
import { copyAllTextMessage, errorMessage, savedMessage, textCapturedMessage, type FeedbackAction, type TextCapturedOutcome } from "@/lib/feedback";
import WelcomeScreen from "./components/WelcomeScreen";
import { useTheme } from "./hooks/useTheme";
import { useDocumentLang } from "./hooks/useDocumentLang";
import { useEditorStore } from "./store/useEditorStore";
import { useShortcuts } from "./hooks/useShortcuts";
import { useImageText } from "./hooks/useImageText";
import { copyAllText } from "./lib/textCopy";

function notifyError(action: FeedbackAction, err: unknown) {
  const msg = errorMessage(action, err);
  if (msg) toast.error(msg, { id: action });
}

export default function App() {
  const { preference, setPreference } = useTheme();
  useDocumentLang();

  const {
    imageData,
    setImageData,
    setTool,
    setIsCapturing,
    exportCanvasFn,
    setExportCanvasFn,
    aboutOpen,
    setAboutOpen,
  } = useEditorStore();

  // ── Idioma de la bandeja y del menú de la app (Rust) ─────────────────────
  const locale = useLocaleStore((s) => s.locale);
  useEffect(() => {
    invoke("set_locale", { locale }).catch(() => {});
  }, [locale]);

  // ── «Acerca de» desde la bandeja o el menú de la app ─────────────────────
  useEffect(() => {
    const unlisten = listen("open-about", () => { useEditorStore.getState().setAboutOpen(true); });
    return () => { unlisten.then((fn) => fn()); };
  }, []);

  // ── Texto de la imagen (en segundo plano) ────────────────────────────────
  useImageText();

  // ── Global shortcut listener ─────────────────────────────────────────────
  useEffect(() => {
    const unlisten = listen("trigger-capture-area", () => { handleCaptureArea(); });
    return () => { unlisten.then((fn) => fn()); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const unlisten = listen<TextCapturedOutcome>("text-captured", (e) => {
      const { kind, text } = textCapturedMessage(e.payload);
      toast[kind](text, { id: "captureText" });
    });
    return () => { unlisten.then((fn) => fn()); };
  }, []);

  // ── Capture handlers ─────────────────────────────────────────────────────
  const handleCaptureFullscreen = useCallback(async () => {
    setIsCapturing(true);
    try {
      const base64 = await invoke<string>("capture_fullscreen");
      setImageData(`data:image/png;base64,${base64}`);
      setTool("arrow");
    } catch (err) { notifyError("captureFullscreen", err); }
    finally { setIsCapturing(false); }
  }, [setImageData, setTool, setIsCapturing]);

  const handleCaptureArea = useCallback(async () => {
    setIsCapturing(true);
    try {
      const base64 = await invoke<string>("capture_area");
      setImageData(`data:image/png;base64,${base64}`);
      setTool("arrow");
    } catch (err: unknown) { notifyError("captureArea", err); }
    finally { setIsCapturing(false); }
  }, [setImageData, setTool, setIsCapturing]);

  const handleCaptureText = useCallback(async () => {
    try {
      await invoke("capture_text");
    } catch (err: unknown) { notifyError("captureText", err); }
  }, []);

  const handlePaste = useCallback(async () => {
    try {
      const base64 = await invoke<string>("paste_from_clipboard");
      setImageData(`data:image/png;base64,${base64}`);
      setTool("arrow");
    } catch (err: unknown) { notifyError("paste", err); }
  }, [setImageData, setTool]);

  // ── Export handlers ──────────────────────────────────────────────────────
  const handleCopy = useCallback(async () => {
    if (!exportCanvasFn) return;
    try {
      await invoke("copy_to_clipboard", { base64Data: exportCanvasFn().split(",")[1] });
      toast.success(t().feedback.copied);
    } catch (err) { notifyError("copy", err); }
  }, [exportCanvasFn]);

  const handleCopyAllText = useCallback(async () => {
    try {
      const { kind, text } = copyAllTextMessage(await copyAllText());
      if (kind === "success") toast.success(text);
      else toast.error(text, { id: "copyText" });
    } catch (err) { notifyError("copyText", err); }
  }, []);

  const handleSave = useCallback(async () => {
    if (!exportCanvasFn) return;
    const filePath = await save({
      filters: [{ name: t().capture.pngFilter, extensions: ["png"] }],
      defaultPath: `~/Desktop/${suggestedFileName(useLocaleStore.getState().locale, Date.now())}`,
    });
    if (!filePath) return;
    try {
      await invoke("save_image", { path: filePath, base64Data: exportCanvasFn().split(",")[1] });
      toast.success(savedMessage(filePath));
    } catch (err) { notifyError("save", err); }
  }, [exportCanvasFn]);

  // ── Keyboard shortcuts ───────────────────────────────────────────────────
  useShortcuts({ onCopy: handleCopy, onCopyAllText: handleCopyAllText, onPaste: handlePaste, onSave: handleSave });

  // ── Close current file ───────────────────────────────────────────────────
  const handleClose = useCallback(() => {
    setImageData(null);
    setTool("arrow");
    setExportCanvasFn(null);
  }, [setImageData, setTool, setExportCanvasFn]);


  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <TooltipProvider>
    <div className="flex flex-col h-full overflow-hidden bg-background">
      <TopBar
        mode={imageData ? "editor" : "welcome"}
        theme={preference}
        onThemeChange={setPreference}
        onCaptureFullscreen={handleCaptureFullscreen}
        onCaptureArea={handleCaptureArea}
        onCaptureText={handleCaptureText}
        onPaste={handlePaste}
        onCopy={handleCopy}
        onCopyAllText={handleCopyAllText}
        onSave={handleSave}
        onClose={handleClose}
      />

      {imageData ? (
        <EditorLayout onCopyAllText={handleCopyAllText} />
      ) : (
        <WelcomeScreen
          onCaptureFullscreen={handleCaptureFullscreen}
          onCaptureArea={handleCaptureArea}
          onPaste={handlePaste}
        />
      )}
    </div>
    <AboutDialog open={aboutOpen} onOpenChange={setAboutOpen} />
    <Toaster position="bottom-center" theme={preference} />
    </TooltipProvider>
  );
}
