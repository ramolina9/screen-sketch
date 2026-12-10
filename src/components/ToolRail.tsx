import { memo, type ComponentType } from "react";
import { Grid3x3, Highlighter, MousePointer2, MoveUpRight, PenLine, Square, Type } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TOOL_DEFINITIONS, type Tool } from "@/types";
import { useT } from "@/i18n";
import { useEditorStore } from "@/store/useEditorStore";

const ICONS: Record<Tool, ComponentType<{ className?: string }>> = {
  select: MousePointer2,
  arrow: MoveUpRight,
  rect: Square,
  highlight: Highlighter,
  text: Type,
  pen: PenLine,
  pixelate: Grid3x3,
};

const ToolRail = memo(function ToolRail() {
  const { tool, setTool } = useEditorStore();
  const m = useT();

  return (
    <nav
      aria-label={m.toolRail.label}
      className="flex flex-col gap-0.5 rounded-xl border border-border bg-card p-1.5 shadow-[0_6px_18px_rgba(15,23,42,0.07)]"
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
                  "flex size-8 items-center justify-center rounded-lg outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--accent-strong)]",
                  active ? "bg-accent-soft text-accent-strong" : "text-icon hover:bg-accent",
                )}
              >
                <Icon className="size-[17px]" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">
              {m.tools[def.id]} · {def.shortcut}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </nav>
  );
});

export default ToolRail;
