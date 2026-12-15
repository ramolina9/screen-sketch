import { useRef, type PointerEvent } from "react";
import type { NormRect } from "@/types";

const style = (r: NormRect) => ({
  left: r.x * 100 + "%",
  top: r.y * 100 + "%",
  width: r.width * 100 + "%",
  height: r.height * 100 + "%",
});
export default function Region({
  src,
  rect,
  setRect,
  highlights = [],
  masks = [],
}: {
  src: string;
  rect: NormRect | null;
  setRect: (r: NormRect | null) => void;
  highlights?: NormRect[];
  masks?: NormRect[];
}) {
  const start = useRef<number[] | null>(null);
  function point(e: PointerEvent<HTMLDivElement>) {
    const b = e.currentTarget.getBoundingClientRect();
    return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height].map((v) =>
      Math.min(1, Math.max(0, v)),
    );
  }
  return (
    <div
      className="relative mx-auto w-fit max-w-full cursor-crosshair touch-none select-none overflow-hidden rounded-lg"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = point(e);
        setRect(null);
      }}
      onLostPointerCapture={() => (start.current = null)}
      onPointerMove={(e) => {
        if (!start.current) return;
        const [a, b] = start.current,
          [x, y] = point(e);
        setRect({ x: Math.min(a, x), y: Math.min(b, y), width: Math.abs(a - x), height: Math.abs(b - y) });
      }}
    >
      <img src={src} draggable={false} alt="" className="block max-h-[46vh] max-w-full" />
      {masks.map((r, i) => (
        <div key={i} className="absolute bg-black" style={style(r)} />
      ))}
      {highlights.map((r, i) => (
        <div key={i} className="absolute bg-yellow-300/55 ring-1 ring-orange-400" style={style(r)} />
      ))}
      {rect && (
        <div
          className="absolute border-2 border-emerald-500 shadow-[0_0_0_4000px_rgba(0,0,0,.3)]"
          style={style(rect)}
        />
      )}
    </div>
  );
}
