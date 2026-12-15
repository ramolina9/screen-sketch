import { useKeys } from "@/store/preferences";
import { ChevronDown, SquareDashedMousePointer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useT } from "@/i18n";

interface CaptureSplitButtonProps {
  disabled?: boolean;
  onCaptureArea: () => void;
  extras?:import("@/types").ExtraActions;
  onCaptureFullscreen: () => void;
  onCaptureText: () => void;
  onPaste: () => void;
}

export default function CaptureSplitButton({ extras,
  disabled, onCaptureArea, onCaptureFullscreen, onCaptureText, onPaste,
}: CaptureSplitButtonProps) {
  const m = useT();
  const keys = useKeys();
  return (
    <div className="flex items-center">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={onCaptureArea}
            className="rounded-l-full rounded-r-none bg-card dark:bg-card"
          >
            <SquareDashedMousePointer />
            {m.common.captureArea}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{keys.captureAreaGlobal}</TooltipContent>
      </Tooltip>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="icon-sm"
            disabled={disabled}
            aria-label={m.topBar.moreCaptureOptions}
            className="-ml-px rounded-r-full rounded-l-none bg-card dark:bg-card"
          >
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onCaptureText}>
            {m.common.captureText} <DropdownMenuShortcut>{keys.captureTextGlobal}</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onCaptureFullscreen}>{m.common.fullscreen}</DropdownMenuItem>
          {extras&&<>
            <DropdownMenuItem onSelect={extras.window}>{m.extra.window}</DropdownMenuItem>
            <DropdownMenuItem onSelect={extras.scroll}>{m.extra.scroll}</DropdownMenuItem>
          </>}
          <DropdownMenuItem onSelect={onPaste}>
            {m.common.pasteImage} <DropdownMenuShortcut>{keys.paste}</DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
