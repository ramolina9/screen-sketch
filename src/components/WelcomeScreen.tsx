import { useKeys } from "@/store/preferences";
import { Clipboard, Crop, ImagePlus, Monitor } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEditorStore } from "@/store/useEditorStore";
import { useT } from "@/i18n";

interface WelcomeScreenProps {
  extras?: import("@/types").ExtraActions;
  onCaptureFullscreen: () => void;
  onCaptureArea: () => void;
  onPaste: () => void;
}

export default function WelcomeScreen({
  extras,
  onCaptureFullscreen,
  onCaptureArea,
  onPaste,
}: WelcomeScreenProps) {
  const isCapturing = useEditorStore((s) => s.isCapturing);
  const m = useT();
  const keys = useKeys();

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 select-none">
      <div className="flex flex-col items-center text-center">
        <img src="/app-icon.png" alt="" width={112} height={112} className="size-28" draggable={false} />
        <h1 className="mt-4 text-[22px] font-semibold text-foreground">Screen Sketch</h1>
        <p className="mt-1 text-sm text-muted-foreground">{m.welcome.tagline}</p>
      </div>

      <div className="flex gap-4">
        <ActionCard
          icon={Crop}
          label={m.welcome.selectArea}
          shortcut={keys.captureAreaGlobal}
          primary
          disabled={isCapturing}
          onClick={onCaptureArea}
        />
        <ActionCard
          icon={Monitor}
          label={m.common.fullscreen}
          disabled={isCapturing}
          onClick={onCaptureFullscreen}
        />
        <ActionCard
          icon={Clipboard}
          label={m.common.pasteImage}
          shortcut={keys.paste}
          disabled={isCapturing}
          onClick={onPaste}
        />
      </div>

      <button
        disabled={isCapturing}
        onClick={extras?.open}
        className="flex w-[632px] hover:bg-card items-center justify-center gap-2 rounded-xl border border-dashed border-icon/35 bg-card/50 py-4 text-sm text-muted-foreground"
      >
        <ImagePlus className="size-5" aria-hidden />
        {m.drop.hint}
      </button>
      {extras && (
        <div className="flex gap-2 text-sm">
          {(["open", "window", "scroll"] as const).map((a) => (
            <button
              key={a}
              disabled={isCapturing}
              onClick={extras[a]}
              className="rounded-full border bg-card px-4 py-2 hover:bg-accent-soft"
            >
              {m.extra[a]}
            </button>
          ))}
        </div>
      )}

      <p className="h-5 text-xs text-muted-foreground">
        {isCapturing
          ? m.common.capturing
          : m.welcome.shortcutsHint.replace(
              /⌃⇧C|⌃⇧T|⌘V|⌘Z/g,
              (k) =>
                ({
                  "⌃⇧C": keys.captureAreaGlobal,
                  "⌃⇧T": keys.captureTextGlobal,
                  "⌘V": keys.paste,
                  "⌘Z": keys.undo,
                })[k]!,
            )}
      </p>
    </div>
  );
}

function ActionCard({
  icon: Icon,
  label,
  shortcut,
  primary = false,
  disabled,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  shortcut?: string;
  primary?: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "group flex h-32 w-[200px] flex-col items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors",
        "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "disabled:cursor-not-allowed disabled:opacity-50",
        primary
          ? "bg-primary text-primary-foreground hover:bg-primary/90"
          : "border border-border bg-card text-foreground hover:bg-accent",
      )}
    >
      <Icon className="size-6" aria-hidden />
      <span>{label}</span>
      <span
        aria-hidden
        className={cn(
          "h-4 text-xs",
          primary ? "text-primary-foreground" : "text-muted-foreground group-hover:text-foreground",
        )}
      >
        {shortcut}
      </span>
    </button>
  );
}
