import { memo, useMemo, useState } from "react";
import { Copy, Download, Ellipsis } from "lucide-react";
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
import CaptureSplitButton from "./CaptureSplitButton";
import ShortcutsDialog from "./ShortcutsDialog";

interface TopBarProps {
  mode: "welcome" | "editor";
  theme: ThemePreference;
  onThemeChange: (p: ThemePreference) => void;
  onCaptureArea: () => void;
  onCaptureFullscreen: () => void;
  onCaptureText: () => void;
  onPaste: () => void;
  onCopy: () => void;
  onCopyAllText: () => void;
  onSave: () => void;
  onClose: () => void;
}

const TopBar = memo(function TopBar({
  mode, theme, onThemeChange,
  onCaptureArea, onCaptureFullscreen, onCaptureText, onPaste, onCopy, onCopyAllText, onSave, onClose,
}: TopBarProps) {
  const locale = useLocaleStore((s) => s.locale);
  const localePreference = useLocaleStore((s) => s.preference);
  const setLocalePreference = useLocaleStore((s) => s.setPreference);
  const m = useT();
  const imageInfo = useEditorStore((s) => s.imageInfo);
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
  const editor = mode === "editor";

  return (
    <header
      data-tauri-drag-region
      className="flex h-[52px] shrink-0 select-none items-center gap-2 border-b border-border bg-toolbar pl-[84px] pr-3"
    >
      <div data-tauri-drag-region className="flex min-w-0 flex-1 items-baseline gap-2">
        <span data-tauri-drag-region className="truncate text-[13px] font-semibold text-foreground">
          {editor && imageInfo ? formatCaptureTitle(imageInfo.capturedAt, locale) : "Screen Sketch"}
        </span>
        {editor && imageInfo && imageInfo.width > 0 && (
          <span data-tauri-drag-region className="text-xs text-muted-foreground">
            {imageInfo.width} × {imageInfo.height}
          </span>
        )}
        {editor && isCapturing && (
          <span data-tauri-drag-region className="text-xs text-muted-foreground">{m.common.capturing}</span>
        )}
      </div>

      {editor && (
        <>
          <CaptureSplitButton
            disabled={isCapturing}
            onCaptureArea={onCaptureArea}
            onCaptureFullscreen={onCaptureFullscreen}
            onCaptureText={onCaptureText}
            onPaste={onPaste}
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="sm" onClick={onCopy}>
                <Copy />
                {m.common.copy}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{m.common.copy} · ⌘C</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="sm" onClick={onSave}>
                <Download />
                {m.common.save}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{m.common.save} · ⌘S</TooltipContent>
          </Tooltip>
        </>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={m.common.moreOptions} className="text-icon">
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>{m.topBar.theme}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme} onValueChange={(v) => onThemeChange(v as ThemePreference)}>
            <DropdownMenuRadioItem value="system">{m.topBar.themeSystem}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="light">{m.topBar.themeLight}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark">{m.topBar.themeDark}</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>{m.language.label}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={localePreference} onValueChange={(v) => setLocalePreference(v as LocalePreference)}>
            <DropdownMenuRadioItem value="system">{m.language.system}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="es">{m.language.names.es}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="en">{m.language.names.en}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="pt">{m.language.names.pt}</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setShortcutsOpen(true)}>{m.topBar.keyboardShortcuts}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setAboutOpen(true)}>{m.topBar.about}</DropdownMenuItem>
          {editor && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled={!hasText} onSelect={onCopyAllText}>
                {m.common.copyAllText} <DropdownMenuShortcut>⌘⇧C</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onClose}>{m.topBar.closeImage}</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </header>
  );
});

export default TopBar;
