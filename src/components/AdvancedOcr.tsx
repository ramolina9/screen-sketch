import { useState } from "react";
import { recognize as recognizeImage } from "@/lib/recognize";
import { toast } from "sonner";
import { useT } from "@/i18n";
import { useEditorStore } from "@/store/useEditorStore";
import type { TextLine, NormRect } from "@/types";
import { visibleLines } from "@/lib/ocrText";
import { decode, surface } from "@/lib/stitch";
import { cropBounds } from "@/lib/crop";
import { table, formatTable } from "@/lib/table";
import { writeText } from "@/lib/files";
import { copyText } from "@/lib/textCopy";
import { savedMessage } from "@/lib/feedback";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import Region from "./Region";
import { Button } from "./ui/button";

export default function AdvancedOcr({ close }: { close: () => void }) {
  const m = useT();
  const { croppedSource, imageData, pixelatedRects: masks, textLines, textStatus } = useEditorStore();
  const src = croppedSource || imageData!;
  const [rect, select] = useState<NormRect | null>(null);
  const [query, search] = useState("");
  const [busy, wait] = useState(false);
  const [area, setArea] = useState<TextLine[] | null>(null);
  const [edited, edit] = useState<string[][] | null>(null);
  const lines = visibleLines(area ?? textLines, masks);
  const hits = query ? lines.filter((l) => l.text.toLocaleLowerCase().includes(query.toLocaleLowerCase())) : [];
  const cells = edited ?? table(lines);
  async function recognize() {
    if (!rect) return;
    wait(true);
    try {
      const img = await decode(src);
      const { width, height } = img;
      const b = cropBounds({ x: 0, y: 0, width, height }, rect);
      const ctx = surface(b.width, b.height);
      ctx.drawImage(img, -b.x, -b.y);
      for (const r of masks)
        ctx.fillRect(
          Math.floor(r.x * width) - b.x - 1,
          Math.floor(r.y * height) - b.y - 1,
          Math.ceil(r.width * width) + 3,
          Math.ceil(r.height * height) + 3,
        );
      const data = await recognizeImage(ctx.canvas.toDataURL());
      setArea(
        data.map((l) => ({
          ...l,
          x: (b.x + l.x * b.width) / width,
          y: (b.y + l.y * b.height) / height,
          width: (l.width * b.width) / width,
          height: (l.height * b.height) / height,
        })),
      );
      edit(null);
    } catch {
      toast.error(m.feedback.errors.captureText);
    } finally {
      wait(false);
    }
  }
  async function send(format: "csv" | "tsv" | "md") {
    const output = formatTable(cells, format);
    try {
      if (format === "csv") {
        const path = await writeText("Screen Sketch", "csv", "\uFEFF" + output);
        if (path) toast.success(savedMessage(path));
      } else {
        await copyText(output);
        toast.success(m.feedback.textCopied);
      }
    } catch {
      toast.error(m.feedback.errors[format === "csv" ? "save" : "copyText"]);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent className="max-h-[92vh] overflow-auto sm:max-w-[94vw]">
        <DialogHeader>
          <DialogTitle>{m.extra.ocr}</DialogTitle>
          <DialogDescription>{m.extra.region}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2 rounded-lg border p-2 text-sm">
              <input
                type="search"
                className="min-w-0 flex-1 rounded-md focus:outline-accent-strong"
                placeholder={m.extra.search}
                aria-label={m.extra.search}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {query && hits.length}
            </div>
            <Region src={src} masks={masks} highlights={hits} rect={rect} setRect={select} />
            <div className="flex gap-2">
              <Button size="sm" disabled={busy || !rect?.height || !rect.width} onClick={recognize}>
                {busy ? "…" : m.extra.read}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  select(null);
                  setArea(null);
                  edit(null);
                }}
              >
                {m.extra.all}
              </Button>
            </div>
          </div>
          <div className="min-w-0 space-y-3">
            <div className="max-h-[52vh] overflow-auto rounded-lg border">
              {cells.length ? (
                <table className="w-full text-sm">
                  <tbody>
                    {cells.map((row, i) => (
                      <tr key={i}>
                        {row.map((v, j) => (
                          <td className="border" key={j}>
                            <input
                              aria-label={i + 1 + " × " + (j + 1)}
                              className="w-full focus:outline-accent-strong min-w-36 px-2 py-2 focus:bg-accent-soft"
                              value={v}
                              onChange={(e) =>
                                edit(
                                  cells.map((r, k) =>
                                    k !== i ? r : r.map((s, l) => (l !== j ? s : e.target.value)),
                                  ),
                                )
                              }
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="p-6 text-sm">{textStatus === "reading" ? "…" : m.extra.empty}</div>
              )}
            </div>
            {!!cells.length && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => send("tsv")}>
                  {m.common.copy} · Excel
                </Button>
                <Button size="sm" variant="outline" onClick={() => send("md")}>
                  Markdown
                </Button>
                <Button size="sm" variant="outline" onClick={() => send("csv")}>
                  CSV
                </Button>
                <Button size="sm" variant="ghost" onClick={() => edit(cells.map((r) => [...r, ""]))}>
                  + {m.extra.column}
                </Button>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
