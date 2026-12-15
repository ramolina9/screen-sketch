import { useKeys } from "@/store/preferences";
import { memo, type ComponentType } from "react";
import { Circle, Crop, Hash, RectangleHorizontal, Grid3x3, Highlighter, MousePointer2, MoveUpRight, PenLine, Square, Type } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TOOL_DEFINITIONS, type Tool } from "@/types";
import { useT } from "@/i18n";
import { useEditorStore } from "@/store/useEditorStore";

const ICONS: Record<Tool, ComponentType<{ className?: string }>> = {
  select: MousePointer2,
  arrow: MoveUpRight,
  ellipse:Circle,
  rect: Square,
  highlight: Highlighter,
  text: Type,
  pen: PenLine,
  pixelate: Grid3x3,
  crop: Crop,
  step: Hash,
  redact: RectangleHorizontal,
};

const ToolRail = memo(function ToolRail() {
  const { tool, setTool } = useEditorStore();
  const m = useT();
  const keys = useKeys();

  return (
    <nav
      aria-label={m.toolRail.label}
      className="flex items-center gap-0.5"
    >
      {TOOL_DEFINITIONS.map((def) => {
        const Icon = ICONS[def.id];
        const active = tool === def.id;
        return (
          <Tooltip key={def.id}>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={m.tools[def.id]}
                aria-pressed={active}
                onClick={() => setTool(def.id)}
                className={cn(
                  "flex size-9 first:mr-1.5 items-center justify-center rounded-lg outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--accent-strong)]",
                  active ? "bg-primary text-primary-foreground" : "text-icon hover:bg-accent",
                )}
              >
                <Icon className={def.id === "redact" ? "size-[18px] fill-current" : "size-[18px]"} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top">
              {m.tools[def.id]} · {keys[def.id]}<br />{m.toolHints[def.id]}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </nav>
  );
});

export default ToolRail;
