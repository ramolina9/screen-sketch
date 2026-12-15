import { useKeys } from "@/store/preferences";
import { useEffect, memo, useMemo, useState } from "react";
import { Copy, Download, ScanText, Settings2, Ellipsis, History, Undo2, Redo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatCaptureTitle } from "@/lib/captureTitle";
import { visibleRowCount } from "@/lib/ocrText";
import { ThemePreference } from "@/hooks/useTheme";
import { useLocaleStore, useT, type LocalePreference } from "@/i18n";
import { useEditorStore } from "@/store/useEditorStore";
import TimerMenu, { type TimedCapture } from "./TimerMenu";
import CaptureSplitButton from "./CaptureSplitButton";
import ShortcutsDialog from "./ShortcutsDialog";

interface TopBarProps {
  mode: "welcome" | "editor";
  theme: ThemePreference;
  onThemeChange: (p: ThemePreference) => void;
  onHistory?: () => void;
  onTimedCapture?: TimedCapture;
  onCaptureArea: () => void;
  extras?: import("@/types").ExtraActions;
  onCaptureFullscreen: () => void;
  onCaptureText: () => void;
  onPaste: () => void;
  onCopy: () => void;
  onCopyAllText: () => void;
  onSave: () => void;
  onClose: () => void;
}

const TopBar = memo(function TopBar({
  extras,
  mode,
  theme,
  onThemeChange,
  onTimedCapture,
  onHistory,
  onCaptureArea,
  onCaptureFullscreen,
  onCaptureText,
  onPaste,
  onCopy,
  onCopyAllText,
  onSave,
  onClose,
}: TopBarProps) {
  const locale = useLocaleStore((s) => s.locale);
  const localePreference = useLocaleStore((s) => s.preference);
  const setLocalePreference = useLocaleStore((s) => s.setPreference);
  const m = useT();
  const keys = useKeys();
  const imageInfo = useEditorStore((s) => s.imageInfo);
  const exportBlocked = useEditorStore((s) => !!s.cropDraft || s.restoring);
  const canUndo = useEditorStore((s) => s.canUndo);
  const canRedo = useEditorStore((s) => s.canRedo);
  const isCapturing = useEditorStore((s) => s.isCapturing);
  const textStatus = useEditorStore((s) => s.textStatus);
  const textLines = useEditorStore((s) => s.textLines);
  const pixelatedRects = useEditorStore((s) => s.pixelatedRects);
  const hasText = useMemo(
    () => textStatus === "ready" && visibleRowCount(textLines, pixelatedRects) > 0,
    [textStatus, textLines, pixelatedRects],
  );
  const setAboutOpen = useEditorStore((s) => s.setAboutOpen);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [general, showGeneral] = useState(false);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (
        e.metaKey &&
        e.key === "," &&
        !useEditorStore.getState().isCapturing &&
        !document.querySelector('[role="dialog"]')
      ) {
        e.preventDefault();
        showGeneral(true);
        setShortcutsOpen(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  const editor = mode === "editor";

  return (
    <header
      data-tauri-drag-region
      className="flex h-[52px] shrink-0 select-none items-center gap-2 pl-[84px] pr-3"
    >
      <div data-tauri-drag-region className="flex min-w-0 flex-1 items-baseline gap-2">
        <span data-tauri-drag-region className="truncate text-[13px] font-semibold text-foreground">
          {editor && imageInfo ? formatCaptureTitle(imageInfo.capturedAt, locale) : "Screen Sketch"}
        </span>
        {editor && imageInfo && imageInfo.width > 0 && (
          <span data-tauri-drag-region className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">
            {imageInfo.width} × {imageInfo.height}
          </span>
        )}
        {editor && isCapturing && (
          <span data-tauri-drag-region className="text-xs text-muted-foreground">
            {m.common.capturing}
          </span>
        )}
      </div>

      {onHistory && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size={editor ? "icon-sm" : "sm"}
              className="rounded-full bg-card dark:bg-card"
              aria-label={m.history.title}
              disabled={isCapturing || exportBlocked}
              onClick={onHistory}
            >
              <History />
              {!editor && m.history.short}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{m.history.title}</TooltipContent>
        </Tooltip>
      )}
      {onTimedCapture && <TimerMenu onStart={onTimedCapture} disabled={isCapturing} compact={editor} />}
      {editor && (
        <>
          <div className="flex rounded-full bg-card px-1 shadow-xs">
            {(
              [
                ["canvas-undo", m.shortcuts.undo, keys.undo, Undo2, canUndo],
                ["canvas-redo", m.shortcuts.redo, keys.redo, Redo2, canRedo],
              ] as const
            ).map(([event, label, key, Icon, enabled]) => (
              <Tooltip key={event}>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="rounded-full"
                    aria-label={label}
                    disabled={!enabled}
                    onClick={() => window.dispatchEvent(new CustomEvent(event))}
                  >
                    <Icon />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {label} · {key}
                </TooltipContent>
              </Tooltip>
            ))}
          </div>
          {extras && (
            <Button
              size="icon-sm"
              variant="outline"
              className="rounded-full"
              aria-label={m.extra.ocr}
              title={m.extra.ocr + " · " + keys.ocr}
              disabled={exportBlocked}
              onClick={extras.ocr}
            >
              <ScanText />
            </Button>
          )}
          <CaptureSplitButton
            extras={extras}
            disabled={isCapturing}
            onCaptureArea={onCaptureArea}
            onCaptureFullscreen={onCaptureFullscreen}
            onCaptureText={onCaptureText}
            onPaste={onPaste}
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                className="rounded-full bg-card dark:bg-card"
                size="sm"
                disabled={exportBlocked}
                onClick={onSave}
              >
                <Download />
                {m.common.save}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {m.common.save} · {keys.save}
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button className="rounded-full shadow-xs" size="sm" disabled={exportBlocked} onClick={onCopy}>
                <Copy />
                {m.common.copy}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {m.common.copy} · {keys.copy}
            </TooltipContent>
          </Tooltip>
        </>
      )}

      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={m.extra.prefs}
        title={m.extra.prefs + " · ⌘,"}
        disabled={isCapturing}
        onClick={() => {
          showGeneral(true);
          setShortcutsOpen(true);
        }}
      >
        <Settings2 />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={m.common.moreOptions} className="text-icon">
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {extras && (
            <>
              <DropdownMenuItem disabled={isCapturing} onSelect={extras.open}>
                {m.extra.open}
                <DropdownMenuShortcut>{keys.open}</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem disabled={isCapturing} onSelect={extras.openProject}>
                {m.extra.openProject}
              </DropdownMenuItem>
              {editor && (
                <>
                  <DropdownMenuItem disabled={exportBlocked} onSelect={extras.saveProject}>
                    {m.extra.saveProject}
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={exportBlocked} onSelect={extras.jpeg}>
                    {m.common.save} · JPEG
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={exportBlocked} onSelect={extras.pdf}>
                    {m.common.save} · PDF
                  </DropdownMenuItem>
                </>
              )}
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuLabel>{m.topBar.theme}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme} onValueChange={(v) => onThemeChange(v as ThemePreference)}>
            <DropdownMenuRadioItem value="system">{m.topBar.themeSystem}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="light">{m.topBar.themeLight}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark">{m.topBar.themeDark}</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>{m.language.label}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={localePreference}
            onValueChange={(v) => setLocalePreference(v as LocalePreference)}
          >
            <DropdownMenuRadioItem value="system">{m.language.system}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="es">{m.language.names.es}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="en">{m.language.names.en}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="pt">{m.language.names.pt}</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              showGeneral(false);
              setShortcutsOpen(true);
            }}
          >
            {m.topBar.keyboardShortcuts}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setAboutOpen(true)}>{m.topBar.about}</DropdownMenuItem>
          {editor && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled={exportBlocked || !hasText} onSelect={onCopyAllText}>
                {m.common.copyAllText} <DropdownMenuShortcut>{keys.copyAllText}</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onClose}>{m.topBar.closeImage}</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ShortcutsDialog
        general={general}
        theme={theme}
        onThemeChange={onThemeChange}
        open={shortcutsOpen}
        onOpenChange={setShortcutsOpen}
      />
    </header>
  );
});

export default TopBar;
