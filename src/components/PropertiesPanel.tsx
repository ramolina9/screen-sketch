import { blockSizes, update, usePrefs, useKeys } from "@/store/preferences";
import { memo, useMemo } from "react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuLabel,
} from "./ui/dropdown-menu";
import { Palette as PaletteIcon, Contrast, RotateCcw } from "lucide-react";
import { cropBounds } from "@/lib/crop";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { palettes, type Palette, STROKE_WIDTHS, toolOptions } from "@/types";
import { useT } from "@/i18n";
import { useEditorStore } from "@/store/useEditorStore";
import { visibleRowCount } from "@/lib/ocrText";
import { linesDetectedMessage } from "@/lib/feedback";

interface PropertiesPanelProps {
  onCopyAllText: () => void;
}

const PropertiesPanel = memo(function PropertiesPanel({ onCopyAllText }: PropertiesPanelProps) {
  const { tool, color, strokeWidth, setColor, setStrokeWidth, nextStep, cropDraft, imageInfo, setTool } =
    useEditorStore();

  const opts = toolOptions(tool);
  const crop = cropDraft && imageInfo && cropBounds({ x: 0, y: 0, ...imageInfo }, cropDraft);
  const m = useT();
  const keys = useKeys();
  const { palette, outlines, block } = usePrefs();
  const colors = palettes[palette];
  const outline = !!outlines[tool];
  const changePalette = (name: string) => {
    const next = name as Palette;
    const swatch = Math.max(
      0,
      colors.findIndex((c) => c.value === color),
    );
    update({ palette: next, swatch });
    setColor(palettes[next][swatch].value);
  };

  return (
    <aside className="flex items-center gap-3 border-l border-border pl-3 select-none">
      <h2 className="sr-only">{m.tools[tool]}</h2>
      {opts.color && (
        <div className="flex items-center gap-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon-sm"
                variant="ghost"
                className="rounded-full"
                aria-label={m.extra.palette}
                title={m.extra.palette + " · " + m.extra[palette]}
              >
                <PaletteIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" sideOffset={14}>
              <DropdownMenuLabel>{m.extra.palette}</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={palette} onValueChange={changePalette}>
                {(Object.keys(palettes) as Palette[]).map((name) => (
                  <DropdownMenuRadioItem key={name} value={name} className="gap-6 py-2">
                    <span className="flex-1">{m.extra[name]}</span>
                    <span className="flex gap-1" aria-hidden>
                      {palettes[name].slice(0, 7).map((c) => (
                        <span
                          key={c.value}
                          className="size-3 rounded-full"
                          style={{ backgroundColor: c.value }}
                        />
                      ))}
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <div className="sr-only">{m.panel.color}</div>
          <div
            role="group"
            aria-label={m.panel.color}
            className="flex items-center gap-2 rounded-xl px-2 py-2 bg-accent"
          >
            {colors.map((c, swatch) => (
              <button
                key={c.value}
                type="button"
                aria-label={m.colors[c.key]}
                aria-pressed={color === c.value}
                title={m.colors[c.key]}
                onClick={() => {
                  setColor(c.value);
                  update({ swatch });
                }}
                style={{ backgroundColor: c.value }}
                className={cn(
                  "size-[17px] rounded-full outline-none transition-shadow",
                  "focus-visible:ring-2 focus-visible:ring-[var(--accent-strong)] focus-visible:ring-offset-2 focus-visible:ring-offset-card",
                  "relative after:absolute after:inset-0 after:rounded-full after:ring-1 after:ring-inset after:ring-foreground/20",
                  color === c.value && "ring-2 ring-offset-2 ring-offset-card ring-[var(--accent-strong)]",
                )}
              />
            ))}
          </div>
        </div>
      )}

      {opts.stroke && (
        <div className="flex items-center gap-3">
          <div className="sr-only">{m.panel.stroke}</div>
          <ToggleGroup
            type="single"
            aria-label={m.panel.stroke}
            value={String(strokeWidth)}
            onValueChange={(v) => v && setStrokeWidth(Number(v))}
            spacing={1}
            className="w-auto"
          >
            {STROKE_WIDTHS.map((w) => (
              <ToggleGroupItem
                key={w}
                value={String(w)}
                aria-label={m.panel.strokeSize(w)}
                className="h-8 min-w-0 w-7 rounded-md px-0 data-[state=on]:bg-accent-soft data-[state=on]:text-accent-strong data-[state=on]:ring-1 data-[state=on]:ring-inset data-[state=on]:ring-[var(--accent-strong)]/30"
              >
                <span className="block w-4 rounded-full bg-current" style={{ height: Math.max(2, w * 0.8) }} />
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      )}

      {opts.color && (
        <Button
          variant={outline ? "secondary" : "ghost"}
          size="icon-sm"
          className={cn(
            "rounded-lg",
            outline && "bg-accent-soft text-accent-strong ring-1 ring-inset ring-accent-strong/40",
          )}
          aria-pressed={outline}
          title={m.extra.outline + " · " + m.tools[tool]}
          aria-label={m.extra.outline}
          onClick={() => update({ outlines: { ...outlines, [tool]: !outline } })}
        >
          <Contrast />
        </Button>
      )}
      {tool === "pixelate" && (
        <label className="flex items-center gap-2 text-xs">
          {m.extra.block}
          <select
            className="rounded-lg border bg-background p-1.5"
            value={block}
            onChange={(e) => update({ block: Number(e.target.value) })}
          >
            {blockSizes.map((size) => (
              <option key={size} value={size}>
                {size} px
              </option>
            ))}
          </select>
        </label>
      )}
      {tool === "step" && (
        <>
          <span className="text-xs tabular-nums">
            {m.panel.next} {nextStep}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={m.panel.restart}
            title={m.panel.restart}
            onClick={() => window.dispatchEvent(new Event("restart-steps"))}
          >
            <RotateCcw />
          </Button>
        </>
      )}
      {tool === "crop" && (
        <>
          {crop && (
            <span className="text-xs tabular-nums">
              {crop.width} × {crop.height} px
            </span>
          )}
          <Button variant="ghost" size="sm" onClick={() => setTool("select")}>
            {m.common.cancel}
          </Button>
          {crop && (
            <Button
              size="sm"
              className="rounded-full"
              onClick={() => window.dispatchEvent(new Event("canvas-crop"))}
            >
              {m.panel.apply}
            </Button>
          )}
        </>
      )}
      {tool === "select" && <TextSection onCopyAllText={onCopyAllText} />}

      <div
        className={
          tool === "pixelate" || tool === "redact" || (tool === "crop" && !crop)
            ? "max-w-64 text-xs text-muted-foreground"
            : "sr-only"
        }
      >
        <p className={tool === "pixelate" ? "sr-only" : undefined}>{m.toolHints[tool]}</p>
        {tool === "pixelate" && <p>{m.extra.pixelHint}</p>}
        <p className="sr-only">
          <span>{m.panel.shortcut}</span>
          <kbd className="rounded border border-border bg-background px-1 font-mono text-[10px]">
            {keys[tool]}
          </kbd>
        </p>
      </div>
    </aside>
  );
});

/** Estado del texto reconocido en la imagen y «Copiar todo el texto» (sin las líneas pixeladas). */
function TextSection({ onCopyAllText }: PropertiesPanelProps) {
  const textStatus = useEditorStore((s) => s.textStatus);
  const textLines = useEditorStore((s) => s.textLines);
  const pixelatedRects = useEditorStore((s) => s.pixelatedRects);
  const m = useT();
  const count = useMemo(() => visibleRowCount(textLines, pixelatedRects), [textLines, pixelatedRects]);

  const status =
    textStatus === "error"
      ? m.panel.readFailed
      : textStatus !== "ready"
        ? m.panel.reading
        : count === 0
          ? m.panel.noText
          : linesDetectedMessage(count);

  return (
    <section aria-labelledby="text-section-title" className="flex items-center gap-3">
      <h3 id="text-section-title" className="sr-only">
        {m.panel.text}
      </h3>
      <div>
        <p className="text-xs">{status}</p>
        <p className="text-[11px] text-muted-foreground">{m.panel.dragToMark}</p>
      </div>
      <Button
        variant="outline"
        size="sm"
        className="rounded-full"
        disabled={textStatus !== "ready" || count === 0}
        onClick={onCopyAllText}
      >
        {m.common.copyAllText}
      </Button>
    </section>
  );
}

export default PropertiesPanel;
