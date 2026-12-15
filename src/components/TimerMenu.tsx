import { useKeys } from "@/store/preferences";
import { usePrefs, update } from "@/store/preferences";
import { Monitor, SquareDashedMousePointer, Timer } from "lucide-react";
import { useT } from "@/i18n";
import { Button } from "./ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "./ui/dropdown-menu";

export type TimedCapture = (interactive: boolean, seconds: number) => void;

export default function TimerMenu({ onStart, disabled, compact }: {
  onStart: TimedCapture;
  disabled: boolean;
  compact: boolean;
}) {
  const delay = usePrefs(s=>s.delay);
  const setDelay = (delay:string)=>update({delay});
  const m = useT();
  const keys = useKeys();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size={compact ? "icon-sm" : "sm"} disabled={disabled}
          className="rounded-full bg-card dark:bg-card" aria-label={m.timer.title} title={m.timer.title}>
          <Timer />
          {!compact && m.timer.title}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>{m.timer.title}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={delay} onValueChange={setDelay} className="flex gap-1">
          {["3", "5", "10"].map((s) => (
            <DropdownMenuRadioItem key={s} value={s} onSelect={e => e.preventDefault()}
              className="flex-1 rounded-lg data-[state=checked]:bg-accent-soft data-[state=checked]:text-accent-strong">
              {s} s
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => onStart(true, Number(delay))}>
          <SquareDashedMousePointer />{m.common.captureArea}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onStart(false, Number(delay))}>
          <Monitor />{m.common.fullscreen}
        </DropdownMenuItem>
        <p className="px-2 py-2 text-xs leading-relaxed text-muted-foreground">{m.timer.hint.replace("⌃⇧C",keys.captureAreaGlobal)}</p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
