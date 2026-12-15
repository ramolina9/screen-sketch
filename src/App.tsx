import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { syncKeys, usePrefs } from "./store/preferences";
import { destination, rememberFolder, project, parseProject, writeText } from "./lib/files";
import AdvancedOcr from "./components/AdvancedOcr";
import Region from "./components/Region";
import type { NormRect } from "./types";
import { stitch } from "./lib/stitch";
import { open, save } from "@tauri-apps/plugin-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import CaptureHistory from "./components/CaptureHistory";
import {
  loadHistory,
  rememberCurrent,
  removeCapture,
  useCaptureHistory,
  type CaptureRecord,
} from "./store/captureHistory";
import EditorLayout from "./components/EditorLayout";
import TopBar from "./components/TopBar";
import AboutDialog from "./components/AboutDialog";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { t, useLocaleStore } from "@/i18n";
import { suggestedFileName } from "@/lib/captureTitle";
import {
  copyAllTextMessage,
  errorMessage,
  savedMessage,
  textCapturedMessage,
  type FeedbackAction,
  type TextCapturedOutcome,
} from "@/lib/feedback";
import WelcomeScreen from "./components/WelcomeScreen";
import { useTheme } from "./hooks/useTheme";
import { useDocumentLang } from "./hooks/useDocumentLang";
import { useEditorStore } from "./store/useEditorStore";
import { useShortcuts } from "./hooks/useShortcuts";
import { ImagePlus } from "lucide-react";
import { useImageDrop } from "./hooks/useImageDrop";
import { useImageText } from "./hooks/useImageText";
import { copyAllText } from "./lib/textCopy";

function notifyError(action: FeedbackAction, err: unknown) {
  const msg = errorMessage(action, err);
  if (msg) toast.error(msg, { id: action });
}

// undefined = sin decisión pendiente, null = cerrar, string = reemplazar.
function applyImage(next: string | null, mode: "auto" | "discard" | "kept" = "auto", entry?: CaptureRecord) {
  const state = useEditorStore.getState();
  if (state.imageData && (entry || next !== state.imageData)) {
    if (mode === "discard" && state.captureId) removeCapture(state.captureId);
    if (mode === "auto") rememberCurrent();
    useCaptureHistory.setState({ excludedId: null });
  }
  state.setImageData(next, entry);
  state.setTool(entry ? "select" : usePrefs.getState().tool);
  if (!next) state.setExportCanvasFn(null);
}

function requestImage(next: string | null) {
  const state = useEditorStore.getState();
  if (state.pendingImage !== undefined || state.saving || state.restoring) return;
  if (
    next !== state.imageData &&
    state.imageData &&
    (state.snapshot !== state.savedSnapshot || state.isTextEditing)
  ) {
    useEditorStore.setState({ pendingImage: next });
    return;
  }
  applyImage(next);
}

export default function App() {
  const { preference, setPreference } = useTheme();
  useDocumentLang();

  const {
    imageData,
    captureId,
    snapshot,
    savedSnapshot,
    nextStep,
    restoring,
    isTextEditing,
    pendingImage,
    saving,
    setIsCapturing,
    exportCanvasFn,
    aboutOpen,
    setAboutOpen,
  } = useEditorStore();

  const [ocr, setOcr] = useState(false);
  const [projectPrompt, setProjectPrompt] = useState(false);
  const [pendingProject, queueProject] = useState<CaptureRecord>();
  const [screen, setScreen] = useState("");
  const [rect, select] = useState<NormRect | null>(null);
  const prefs = usePrefs();
  useEffect(() => {
    if ("__TAURI_INTERNALS__" in window) {
      void invoke("recording_shortcut", { active: false });
      syncKeys(usePrefs.getState().keys).catch(() => toast.error(t().extra.conflict, { id: "shortcut" }));
    }
  }, []);
  const [historyOpen, setHistoryOpen] = useState(false);
  const ready = useCaptureHistory((s) => s.ready);
  const historyError = useCaptureHistory((s) => s.error);
  useEffect(() => {
    if (historyError) toast.error(t().history.error, { id: "history-error" });
  }, [historyError]);
  useEffect(() => {
    void loadHistory();
  }, []);
  // Agrupar cambios rápidos. Los cambios de documento se guardan también en forma síncrona.
  useEffect(() => {
    if (!ready || !snapshot || restoring || isTextEditing || historyOpen || pendingImage !== undefined) return;
    const flush = () => {
      if (useEditorStore.getState().captureId === captureId) rememberCurrent();
    };
    const onVisibility = () => {
      if (document.hidden) flush();
    };
    const id = window.setTimeout(flush, 450);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [
    ready,
    captureId,
    snapshot,
    savedSnapshot,
    nextStep,
    restoring,
    isTextEditing,
    pendingImage,
    historyOpen,
  ]);

  function restore(entry: CaptureRecord) {
    const state = useEditorStore.getState();
    if (state.saving || state.restoring || state.isCapturing) return;
    setHistoryOpen(false);
    state.setImageData(entry.imageData, entry);
    state.setTool("select");
    useCaptureHistory.setState({ excludedId: null });
  }

  // ── Idioma de la bandeja y del menú de la app (Rust) ─────────────────────
  const locale = useLocaleStore((s) => s.locale);
  useEffect(() => {
    invoke("set_locale", { locale }).catch(() => {});
  }, [locale]);

  // ── «Acerca de» desde la bandeja o el menú de la app ─────────────────────
  useEffect(() => {
    const unlisten = listen("open-about", () => {
      useEditorStore.getState().setAboutOpen(true);
    });
    return () => {
      unlisten.then((fn) => fn());
    };
  }, []);

  // ── Texto de la imagen (en segundo plano) ────────────────────────────────
  useImageText();

  // ── Global shortcut listener ─────────────────────────────────────────────
  useEffect(() => {
    const unlisten = listen("trigger-capture-area", () => {
      if (document.querySelector('[role="dialog"]') || useEditorStore.getState().isCapturing) return;
      if (usePrefs.getState().quick) {
        setIsCapturing(true);
        invoke("quick_copy")
          .then(() => toast.success(t().feedback.copied))
          .catch((e) => notifyError("captureArea", e))
          .finally(() => setIsCapturing(false));
      } else handleCaptureArea();
    });
    return () => {
      unlisten.then((fn) => fn());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const unlisten = listen<TextCapturedOutcome>("text-captured", (e) => {
      const { kind, text } = textCapturedMessage(e.payload);
      toast[kind](text, { id: "captureText" });
    });
    return () => {
      unlisten.then((fn) => fn());
    };
  }, []);

  // ── Capture handlers ─────────────────────────────────────────────────────
  const [importing, setImporting] = useState(false);
  const loadImage = useCallback(
    async (
      command:
        | "capture_window"
        | "capture_fullscreen"
        | "capture_area"
        | "paste_from_clipboard"
        | "capture_timed"
        | "import_image",
      action: FeedbackAction | "drop",
      args?: Record<string, unknown>,
    ) => {
      const state = useEditorStore.getState();
      if (
        state.isCapturing ||
        state.saving ||
        state.restoring ||
        state.pendingImage !== undefined ||
        document.querySelector('[role="dialog"]')
      )
        return;
      setIsCapturing(true);
      try {
        if (action === "drop") setImporting(true);
        const base64 = args ? await invoke<string>(command, args) : await invoke<string>(command);
        requestImage(`data:image/png;base64,${base64}`);
        if (command.startsWith("capture_") && usePrefs.getState().autoCopy)
          await invoke("copy_to_clipboard", { base64Data: base64 }).catch((e) => notifyError("copy", e));
      } catch (err) {
        if (action === "drop") toast.error(t().drop.failed, { id: "drop" });
        else notifyError(action, err);
      } finally {
        setImporting(false);
        setIsCapturing(false);
      }
    },
    [setIsCapturing],
  );

  const openDrop = useCallback((path: string) => loadImage("import_image", "drop", { path }), [loadImage]);
  const dragging = useImageDrop(openDrop);
  const handleTimedCapture = (interactive: boolean, seconds: number) =>
    loadImage("capture_timed", interactive ? "captureArea" : "captureFullscreen", { interactive, seconds });
  const handleCaptureFullscreen = () => loadImage("capture_fullscreen", "captureFullscreen");
  const handleCaptureArea = () => loadImage("capture_area", "captureArea");
  const handlePaste = useCallback(() => loadImage("paste_from_clipboard", "paste"), [loadImage]);

  const handleCaptureText = useCallback(async () => {
    try {
      await invoke("capture_text");
    } catch (err: unknown) {
      notifyError("captureText", err);
    }
  }, []);

  // ── Export handlers ──────────────────────────────────────────────────────
  const handleCopy = useCallback(async () => {
    if (!exportCanvasFn || useEditorStore.getState().restoring) return;
    try {
      await invoke("copy_to_clipboard", { base64Data: exportCanvasFn().split(",")[1] });
      toast.success(t().feedback.copied);
    } catch (err) {
      notifyError("copy", err);
    }
  }, [exportCanvasFn]);

  const handleCopyAllText = useCallback(async () => {
    try {
      const { kind, text } = copyAllTextMessage(await copyAllText());
      if (kind === "success") toast.success(text);
      else toast.error(text, { id: "copyText" });
    } catch (err) {
      notifyError("copyText", err);
    }
  }, []);

  const handleSave = useCallback(async () => {
    const state = useEditorStore.getState();
    if (!exportCanvasFn || state.saving || state.restoring || state.isCapturing) return false;
    useEditorStore.setState({ saving: true });
    try {
      const filePath = await save({
        filters: [{ name: t().capture.pngFilter, extensions: ["png"] }],
        defaultPath: destination(suggestedFileName(useLocaleStore.getState().locale, Date.now())),
      });
      if (!filePath) return false;
      const { snapshot } = useEditorStore.getState();
      await invoke("save_image", { path: filePath, base64Data: exportCanvasFn().split(",")[1] });
      rememberFolder(filePath);
      useEditorStore.setState({ savedSnapshot: snapshot });
      toast.success(savedMessage(filePath));
      return useEditorStore.getState().snapshot === snapshot;
    } catch (err) {
      notifyError("save", err);
      return false;
    } finally {
      useEditorStore.setState({ saving: false });
    }
  }, [exportCanvasFn]);

  async function openFile(editable = false) {
    if (useEditorStore.getState().isCapturing) return;
    try {
      const path = await open({
        multiple: false,
        filters: [
          {
            name: "Screen Sketch",
            extensions: editable
              ? ["screensketch"]
              : ["png", "jpg", "jpeg", "heic", "heif", "webp", "bmp", "gif", "tiff", "tif"],
          },
        ],
      });
      if (!path) return;
      if (!editable) return await openDrop(path);
      const entry = await parseProject(await invoke<string>("open_project", { path }));
      const state = useEditorStore.getState();
      if (state.saving || state.restoring || state.pendingImage !== undefined || state.isCapturing) return;
      if (state.imageData && (state.snapshot !== state.savedSnapshot || state.isTextEditing)) {
        queueProject(entry);
        useEditorStore.setState({ pendingImage: entry.imageData });
      } else applyImage(entry.imageData, "auto", entry);
    } catch {
      toast.error(editable ? t().extra.badFile : t().drop.failed);
    }
  }
  async function exportFile(format: "screensketch" | "jpeg" | "pdf") {
    const state = useEditorStore.getState();
    if (!state.exportCanvasFn || state.saving || state.isCapturing || state.restoring || state.cropDraft)
      return;
    setProjectPrompt(false);
    useEditorStore.setState({ saving: true });
    try {
      const name = suggestedFileName(useLocaleStore.getState().locale, Date.now()).replace(/\.png$/i, "");
      if (format === "screensketch") {
        const record = state.archiveFn?.();
        if (!record) throw Error();
        const path = await writeText(name, format, project(record));
        if (path) {
          useEditorStore.setState({ savedSnapshot: record.edits.frames[record.edits.index] });
          toast.success(savedMessage(path));
        }
      } else {
        const ext = format === "jpeg" ? "jpg" : "pdf";
        const path = await save({
          defaultPath: destination(name + "." + ext),
          filters: [{ name: format.toUpperCase(), extensions: [ext] }],
        });
        if (!path) return;
        await invoke("export_image", { path, format, base64Data: state.exportCanvasFn().split(",")[1] });
        rememberFolder(path);
        toast.success(savedMessage(path));
      }
    } catch (e) {
      notifyError("save", e);
    } finally {
      useEditorStore.setState({ saving: false });
    }
  }
  async function scrollCapture(region?: NormRect) {
    if (useEditorStore.getState().isCapturing) return;
    setIsCapturing(true);
    try {
      if (!region) {
        select(null);
        setScreen("data:image/png;base64," + (await invoke<string>("capture_fullscreen")));
        return;
      }
      setScreen("");
      const frames = await invoke<string[]>("capture_scroll", {
        region: [region.x, region.y, region.width, region.height],
      });
      const result = await stitch(frames);
      requestImage(result);
      if (prefs.autoCopy)
        await invoke("copy_to_clipboard", { base64Data: result.split(",")[1] }).catch((e) =>
          notifyError("copy", e),
        );
      toast.info(t().extra.limit);
    } catch (e) {
      if (e !== "capture_cancelled")
        toast.error(region ? t().extra.failed : t().feedback.errors.captureFullscreen);
    } finally {
      setIsCapturing(false);
    }
  }
  const extras = {
    open: () => openFile(),
    openProject: () => openFile(true),
    saveProject: () => setProjectPrompt(true),
    jpeg: () => exportFile("jpeg"),
    pdf: () => exportFile("pdf"),
    ocr: () => setOcr(true),
    window: () => loadImage("capture_window", "captureArea"),
    scroll: () => scrollCapture(),
  };
  function resolveChange(next: string | null, mode: "auto" | "discard" | "kept" = "auto") {
    applyImage(next, mode, pendingProject);
    queueProject(undefined);
  }
  // ── Keyboard shortcuts ───────────────────────────────────────────────────
  useShortcuts({
    onOpen: extras.open,
    onOcr: extras.ocr,
    onCopy: handleCopy,
    onCopyAllText: handleCopyAllText,
    onPaste: handlePaste,
    onSave: handleSave,
  });

  // ── Close current file ───────────────────────────────────────────────────
  const handleClose = () => {
    if (!useEditorStore.getState().isCapturing) requestImage(null);
  };
  const cancelChange = () => {
    if (!saving) queueProject(undefined);
    if (!useEditorStore.getState().saving) useEditorStore.setState({ pendingImage: undefined });
  };
  const messages = t();

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <TooltipProvider>
      <div className="flex flex-col h-full overflow-hidden bg-background">
        <TopBar
          extras={extras}
          mode={imageData ? "editor" : "welcome"}
          theme={preference}
          onThemeChange={setPreference}
          onHistory={() => {
            rememberCurrent();
            setHistoryOpen(true);
          }}
          onTimedCapture={handleTimedCapture}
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
          <EditorLayout key={captureId} onCopyAllText={handleCopyAllText} />
        ) : (
          <WelcomeScreen
            extras={extras}
            onCaptureFullscreen={handleCaptureFullscreen}
            onCaptureArea={handleCaptureArea}
            onPaste={handlePaste}
          />
        )}
      </div>
      {(dragging || importing) && (
        <div
          role="status"
          className="pointer-events-none fixed inset-3 z-[60] flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-accent-strong bg-card/95 text-foreground"
        >
          <ImagePlus className="size-10 text-accent-strong" aria-hidden />
          <span className="text-lg font-semibold">
            {importing ? messages.drop.loading : messages.drop.release}
          </span>
          <span className="text-sm text-muted-foreground">PNG · JPEG · HEIC · WebP · TIFF · GIF · BMP</span>
        </div>
      )}
      {ocr && imageData && <AdvancedOcr close={() => setOcr(false)} />}
      <Dialog open={projectPrompt} onOpenChange={setProjectPrompt}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{messages.extra.saveProject}</DialogTitle>
            <DialogDescription>{messages.extra.privacy}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setProjectPrompt(false)}>
              {messages.common.cancel}
            </Button>
            <Button onClick={() => exportFile("screensketch")}>{messages.common.save}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!screen}
        onOpenChange={(v) => {
          if (!v) setScreen("");
        }}
      >
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{messages.extra.scroll}</DialogTitle>
            <DialogDescription>
              {messages.extra.scrollHelp} {prefs.keys.captureAreaGlobal}. {messages.extra.limit}
            </DialogDescription>
          </DialogHeader>
          {screen && <Region src={screen} rect={rect} setRect={select} />}
          <DialogFooter>
            <Button variant="outline" onClick={() => setScreen("")}>
              {messages.common.cancel}
            </Button>
            <Button
              disabled={!rect || rect.width < 0.02 || rect.height < 0.05}
              onClick={() => scrollCapture(rect!)}
            >
              {messages.extra.begin}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {historyOpen && <CaptureHistory onOpen={restore} onClose={() => setHistoryOpen(false)} />}
      <Dialog
        open={pendingImage !== undefined}
        onOpenChange={(open) => {
          if (!open) cancelChange();
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{messages.unsaved.title}</DialogTitle>
            <DialogDescription>{messages.unsaved.description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={saving} onClick={cancelChange}>
              {messages.common.cancel}
            </Button>
            <Button
              variant="ghost"
              disabled={saving}
              onClick={() => {
                if (pendingImage !== undefined) resolveChange(pendingImage, "discard");
              }}
            >
              {messages.unsaved.discard}
            </Button>
            <Button
              variant="outline"
              disabled={saving}
              onClick={() => {
                if (pendingImage !== undefined && rememberCurrent(true)) resolveChange(pendingImage, "kept");
              }}
            >
              {messages.unsaved.keep}
            </Button>
            <Button
              disabled={saving}
              onClick={async () => {
                if (pendingImage !== undefined && (await handleSave())) resolveChange(pendingImage);
              }}
            >
              {messages.common.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AboutDialog open={aboutOpen} onOpenChange={setAboutOpen} />
      <Toaster position="bottom-center" offset={imageData ? 88 : 24} theme={preference} />
    </TooltipProvider>
  );
}
