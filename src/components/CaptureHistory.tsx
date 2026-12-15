import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import { fabric } from "fabric";
import { decode } from "@/lib/stitch";
import { toggleFavorite } from "@/store/captureHistory";
import { Star, Copy, History, Trash2 } from "lucide-react";
import { useLocaleStore, useT } from "@/i18n";
import { formatCaptureTitle } from "@/lib/captureTitle";
import {
  rememberCurrent,
  removeCapture,
  setPersistence,
  useCaptureHistory,
  type CaptureRecord,
} from "@/store/captureHistory";
import { useEditorStore } from "@/store/useEditorStore";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";

interface Props {
  onClose: () => void;
  onOpen: (entry: CaptureRecord) => void;
}

export default function CaptureHistory({ onOpen, onClose }: Props) {
  const { entries, persistent, ready, error, excludedId } = useCaptureHistory();
  const active = useEditorStore((s) => s.captureId);
  const locale = useLocaleStore((s) => s.locale);
  const { history: m, common, extra, feedback } = useT();
  async function copy(entry: CaptureRecord) {
    const canvas = new fabric.StaticCanvas(null, { enableRetinaScaling: false });
    try {
      const { objects, crop } = JSON.parse(entry.edits.frames[entry.edits.index]);
      const img = await decode(entry.imageData);
      const { x, y, width, height } = crop ?? { x: 0, y: 0, width: img.width, height: img.height };
      canvas.setDimensions({ width, height });
      await new Promise<void>((resolve) => canvas.loadFromJSON({ objects }, () => resolve()));
      if (canvas.getObjects().length !== objects.length) throw Error();
      canvas.backgroundImage = new fabric.Image(img, {
        cropX: x,
        cropY: y,
        width,
        height,
        scaleX: entry.scale,
        scaleY: entry.scale,
      });
      canvas.setZoom(1 / entry.scale);
      const base64Data = canvas.toDataURL({ format: "png", enableRetinaScaling: false }).split(",")[1];
      await invoke("copy_to_clipboard", { base64Data });
      toast.success(feedback.copied);
    } catch {
      toast.error(feedback.errors.copy);
    } finally {
      canvas.dispose();
    }
  }
  const [remove, setRemove] = useState<CaptureRecord | "all" | null>(null);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        data-capture-history=""
        className="sm:max-w-3xl max-h-[90vh] grid-rows-[auto_minmax(0,1fr)_auto]"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="size-5" />
            {m.title}
          </DialogTitle>
          <DialogDescription>{m.subtitle}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto p-1">
          {!entries.length ? (
            <p className="py-12 text-center text-sm text-muted-foreground">{m.empty}</p>
          ) : (
            <ul className="grid grid-cols-3 gap-3">
              {entries
                .slice()
                .sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite))
                .map((entry) => {
                  const title = formatCaptureTitle(new Date(entry.capturedAt), locale);
                  const current = entry.id === active;
                  return (
                    <li key={entry.id} className="relative">
                      <button
                        type="button"
                        className="group w-full overflow-hidden rounded-xl border bg-card text-left transition hover:border-accent-strong focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={() => (current ? onClose() : onOpen(entry))}
                        aria-current={current}
                      >
                        <div className="relative flex h-32 items-center justify-center bg-muted p-2">
                          <img
                            src={entry.preview}
                            alt=""
                            draggable={false}
                            className="max-h-full max-w-full rounded shadow-sm"
                          />
                          {current && (
                            <span className="absolute bottom-2 left-2 rounded-full bg-accent px-2 py-1 text-xs font-medium text-accent-foreground">
                              {m.active}
                            </span>
                          )}
                        </div>
                        <div className="px-3 py-2 pr-10">
                          <div className="truncate text-[13px] font-medium">{title}</div>
                          <div className="text-xs tabular-nums text-muted-foreground">
                            {entry.width} × {entry.height} px
                          </div>
                        </div>
                      </button>
                      <div className="absolute top-2 right-2 flex rounded-full bg-card shadow-sm">
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-pressed={!!entry.favorite}
                          aria-label={extra.favorite + " · " + title}
                          onClick={() => toggleFavorite(entry.id)}
                        >
                          <Star fill={entry.favorite ? "currentColor" : "none"} />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={common.copy + " · " + title}
                          onClick={() => copy(entry)}
                        >
                          <Copy />
                        </Button>
                      </div>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        className="absolute right-2 bottom-3 text-muted-foreground hover:text-destructive"
                        aria-label={m.remove + " · " + title}
                        onClick={() => setRemove(entry)}
                      >
                        <Trash2 />
                      </Button>
                    </li>
                  );
                })}
            </ul>
          )}
        </div>
        <div className="space-y-2 border-t pt-3">
          {remove !== null ? (
            <div className="flex items-center gap-2">
              <p className="flex-1 text-sm">
                {remove === "all" ? m.confirm : formatCaptureTitle(new Date(remove.capturedAt), locale)}
              </p>
              <Button size="sm" variant="outline" onClick={() => setRemove(null)}>
                {common.cancel}
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => {
                  removeCapture(remove === "all" ? undefined : remove.id);
                  setRemove(null);
                }}
              >
                {remove === "all" ? m.clear : m.remove}
              </Button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <label className="flex flex-1 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-accent-strong"
                    checked={persistent}
                    disabled={!ready}
                    onChange={(e) => setPersistence(e.target.checked)}
                  />
                  {m.persist}
                </label>
                {active && excludedId === active && (
                  <Button size="sm" onClick={() => rememberCurrent(true)}>
                    {m.add}
                  </Button>
                )}
                <Button variant="outline" size="sm" disabled={!entries.length} onClick={() => setRemove("all")}>
                  {m.clear}
                </Button>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {!persistent && <strong>{m.session}. </strong>}
                {m.privacy}
              </p>
            </>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {m.error}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
