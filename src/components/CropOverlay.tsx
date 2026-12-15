import { useEffect, useRef, type PointerEvent } from "react";
import { useEditorStore } from "@/store/useEditorStore";

function point(e: PointerEvent<HTMLDivElement>) {
  const rect = e.currentTarget.getBoundingClientRect();
  const unit = (v: number) => Math.max(0, Math.min(1, v));
  return { x: unit((e.clientX - rect.left) / rect.width), y: unit((e.clientY - rect.top) / rect.height) };
}

export default function CropOverlay() {
  const start = useRef<{ x: number; y: number } | null>(null);
  const draft = useEditorStore((s) => s.cropDraft);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const state = useEditorStore.getState();
      if (state.pendingImage !== undefined || state.restoring || state.saving ||
          (e.target as Element)?.closest?.('[role="dialog"],[role="menu"],input')) return;
      if (e.key === "Escape") state.setTool("select");
      if (e.key === "Enter" && state.cropDraft && !start.current && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        window.dispatchEvent(new Event("canvas-crop"));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function update(e: PointerEvent<HTMLDivElement>) {
    const a = start.current;
    if (!a) return;
    const b = point(e);
    const width = Math.abs(b.x - a.x);
    const height = Math.abs(b.y - a.y);
    const { clientWidth, clientHeight } = e.currentTarget;
    useEditorStore.setState({
      cropDraft: width * clientWidth < 3 || height * clientHeight < 3 ? null : {
        x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width, height,
      },
    });
  }

  return (
    <div tabIndex={-1} className="absolute inset-0 cursor-crosshair touch-none overflow-hidden rounded-lg"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.focus();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = point(e);
        useEditorStore.setState({ cropDraft: null });
      }}
      onPointerMove={update}
      onPointerUp={(e) => { update(e); start.current = null; }}
      onPointerCancel={() => { start.current = null; useEditorStore.setState({ cropDraft: null }); }}
    >
      {draft && (
        <div className="absolute pointer-events-none border-2 border-white" style={{
          left: draft.x * 100 + "%", top: draft.y * 100 + "%",
          width: draft.width * 100 + "%", height: draft.height * 100 + "%",
          boxShadow: "0 0 0 10000px rgba(25,21,18,.52), inset 0 0 0 1px #0006",
        }}>
          <div className="absolute inset-x-1/3 inset-y-0 border-x border-white/70" />
          <div className="absolute inset-y-1/3 inset-x-0 border-y border-white/70" />
        </div>
      )}
    </div>
  );
}
