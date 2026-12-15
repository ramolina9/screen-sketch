import { useEffect, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useT } from "@/i18n";
import { Button } from "./ui/button";
import Canvas from "./Canvas";
import PropertiesPanel from "./PropertiesPanel";
import ToolRail from "./ToolRail";

interface EditorLayoutProps {
  onCopyAllText: () => void;
}

export default function EditorLayout({ onCopyAllText }: EditorLayoutProps) {
  const [zoom, setZoom] = useState(100);
  useEffect(() => {
    const plus = () => setZoom((z) => Math.min(400, z + 25));
    const minus = () => setZoom((z) => Math.max(50, z - 25));
    const fit = () => setZoom(100);
    const wheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey) || !(e.target instanceof Element && e.target.closest(".canvas-viewport")))
        return;
      e.preventDefault();
      if (e.deltaY < 0) plus();
      else minus();
    };
    window.addEventListener("wheel", wheel, { passive: false });
    const events = { "canvas-zoomIn": plus, "canvas-zoomOut": minus, "canvas-fit": fit };
    Object.entries(events).forEach(([k, v]) => window.addEventListener(k, v));
    return () => {
      window.removeEventListener("wheel", wheel);
      Object.entries(events).forEach(([k, v]) => window.removeEventListener(k, v));
    };
  }, []);
  const { panel } = useT();

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Canvas zoom={zoom} />
      <div className="relative flex shrink-0 items-center justify-center pb-4 pt-1">
        <div className="sketch-dock flex h-14 items-center gap-3 rounded-[19px] bg-card px-2">
          <ToolRail />
          <PropertiesPanel onCopyAllText={onCopyAllText} />
        </div>
        <div className="absolute right-4 flex items-center rounded-full bg-card px-1 shadow-sm">
          <Button
            variant="ghost"
            size="icon-sm"
            className="rounded-full"
            aria-label={panel.zoomOut}
            disabled={zoom <= 50}
            onClick={() => setZoom(zoom - 25)}
          >
            <Minus />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="w-16 rounded-full text-xs tabular-nums"
            aria-label={panel.fit}
            title={panel.fit}
            onClick={() => setZoom(100)}
          >
            {zoom === 100 ? panel.fit : zoom + "%"}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="rounded-full"
            aria-label={panel.zoomIn}
            disabled={zoom >= 400}
            onClick={() => setZoom(zoom + 25)}
          >
            <Plus />
          </Button>
        </div>
      </div>
    </div>
  );
}
