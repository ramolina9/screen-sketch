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
  onCaptureFullscreen: () => void;
  onCaptureText: () => void;
  onPaste: () => void;
}

export default function CaptureSplitButton({
  disabled, onCaptureArea, onCaptureFullscreen, onCaptureText, onPaste,
}: CaptureSplitButtonProps) {
  const m = useT();
  return (
    <div className="flex items-center">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={onCaptureArea}
            className="rounded-r-none"
          >
            <SquareDashedMousePointer />
            {m.common.captureArea}
          </Button>
        </TooltipTrigger>
        <TooltipContent>⌃⇧C</TooltipContent>
      </Tooltip>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="icon-sm"
            disabled={disabled}
            aria-label={m.topBar.moreCaptureOptions}
            className="-ml-px rounded-l-none"
          >
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onCaptureText}>
            {m.common.captureText} <DropdownMenuShortcut>⌃⇧T</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onCaptureFullscreen}>{m.common.fullscreen}</DropdownMenuItem>
          <DropdownMenuItem onSelect={onPaste}>
            {m.common.pasteImage} <DropdownMenuShortcut>⌘V</DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
