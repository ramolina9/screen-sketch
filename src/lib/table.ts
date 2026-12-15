import type { TextLine } from "@/types";
import { readingRows } from "./ocrText";

export function table(lines: TextLine[]) {
  const rows = readingRows(lines);
  const anchors = rows.reduce<TextLine[]>((a, b) => (a.length >= b.length ? a : b), []);
  return rows.map((row) => {
    const cells = anchors.map(() => "");
    let next = 0;
    row.forEach((line, i) => {
      const dist = (a: TextLine) =>
        Math.min(Math.abs(a.x - line.x), Math.abs(a.x + a.width - line.x - line.width));
      let best = next;
      for (let j = next + 1; j <= anchors.length - row.length + i; j++)
        if (dist(anchors[j]) < dist(anchors[best])) best = j;
      cells[best] = line.text;
      next = best + 1;
    });
    return cells;
  });
}
export function formatTable(rows: string[][], format: "csv" | "tsv" | "md") {
  if (format === "md") {
    const out = rows.map(
      (row) =>
        "| " +
        row
          .map((v) =>
            v
              .replace(/\\/g, "\\\\")
              .replace(/\|/g, "\\|")
              .replace(/[\r\n]+/g, " "),
          )
          .join(" | ") +
        " |",
    );
    if (rows.length) out.splice(1, 0, "| " + "--- | ".repeat(rows[0].length).trim());
    return out.join("\n");
  }
  return rows
    .map((row) =>
      row
        .map((value) => {
          const text = value.replace(/[\r\n\t]+/g, " ");
          const safe = /^\s*[=+@-]/.test(text) && !/^[-+]\d+([.,]\d+)?$/.test(text) ? "'" + text : text;
          return format === "csv" ? '"' + safe.replace(/"/g, '""') + '"' : safe;
        })
        .join(format === "csv" ? "," : "\t"),
    )
    .join(format === "csv" ? "\r\n" : "\n");
}
