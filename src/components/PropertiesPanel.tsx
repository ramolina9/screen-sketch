import { memo, useMemo } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PALETTE_COLORS, STROKE_WIDTHS, TOOL_DEFINITIONS, toolOptions } from "@/types";
import { useT } from "@/i18n";
import { useEditorStore } from "@/store/useEditorStore";
import { visibleRowCount } from "@/lib/ocrText";
import { linesDetectedMessage } from "@/lib/feedback";

interface PropertiesPanelProps {
  onCopyAllText: () => void;
}

const PropertiesPanel = memo(function PropertiesPanel({ onCopyAllText }: PropertiesPanelProps) {
  const { tool, color, strokeWidth, setColor, setStrokeWidth } = useEditorStore();
  const def = TOOL_DEFINITIONS.find((d) => d.id === tool);
  const opts = toolOptions(tool);
  const m = useT();

  return (
    <aside
      // 259px fijo: la variante más alta es Seleccionar (sección Texto + pista), que entra justa (medido en el navegador: contenido hasta 246 de 246.5px útiles). Flecha/Rectángulo miden 258.25px.
      className="flex h-[259px] w-[200px] flex-col rounded-xl border border-border bg-card p-3 text-foreground shadow-[0_6px_18px_rgba(15,23,42,0.07)] select-none"
    >
      <h2 className="mb-2.5 text-[13px] font-semibold">{m.tools[tool]}</h2>

      {opts.color && (
        <div className="mb-3">
          <div className="mb-1.5 text-[11px] text-muted-foreground">{m.panel.color}</div>
          <div role="group" aria-label={m.panel.color} className="grid grid-cols-[repeat(4,18px)] gap-[9px] p-[3px]">
            {PALETTE_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-label={m.colors[c.key]}
                aria-pressed={color === c.value}
                onClick={() => setColor(c.value)}
                style={{ backgroundColor: c.value }}
                className={cn(
                  "size-[18px] rounded-full outline-none transition-shadow",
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
        <div className="mb-3">
          <div className="mb-1.5 text-[11px] text-muted-foreground">{m.panel.stroke}</div>
          <ToggleGroup
            type="single"
            aria-label={m.panel.stroke}
            value={String(strokeWidth)}
            onValueChange={(v) => v && setStrokeWidth(Number(v))}
            spacing={1}
            className="w-full"
          >
            {STROKE_WIDTHS.map((w) => (
              <ToggleGroupItem
                key={w}
                value={String(w)}
                aria-label={m.panel.strokeSize(w)}
                className="h-[26px] min-w-0 flex-1 shrink basis-0 rounded-md px-0 data-[state=on]:bg-accent-soft data-[state=on]:text-accent-strong data-[state=on]:ring-1 data-[state=on]:ring-inset data-[state=on]:ring-[var(--accent-strong)]/30"
              >
                <span
                  className="block w-4 rounded-full bg-current"
                  style={{ height: Math.max(2, w * 0.8) }}
                />
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      )}

      {tool === "select" && <TextSection onCopyAllText={onCopyAllText} />}

      <div className="mt-auto space-y-1.5 text-[11px] text-muted-foreground">
        <p className="leading-snug">{m.toolHints[tool]}</p>
        <p className="flex items-center gap-1.5">
          <span>{m.panel.shortcut}</span>
          <kbd className="rounded border border-border bg-background px-1 font-mono text-[10px]">
            {def?.shortcut}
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
    textStatus === "error" ? m.panel.readFailed
    : textStatus !== "ready" ? m.panel.reading
    : count === 0 ? m.panel.noText
    : linesDetectedMessage(count);

  return (
    <section aria-labelledby="text-section-title" className="mb-3">
      <h3 id="text-section-title" className="mb-1.5 text-[11px] font-normal text-muted-foreground">{m.panel.text}</h3>
      <p className="mb-2 text-[12px]">{status}</p>
      <Button
        variant="outline"
        size="sm"
        className="mb-2 w-full"
        disabled={textStatus !== "ready" || count === 0}
        onClick={onCopyAllText}
      >
        {m.common.copyAllText}
      </Button>
      <p className="text-[11px] leading-snug text-muted-foreground">{m.panel.dragToMark}</p>
    </section>
  );
}

export default PropertiesPanel;
