import { describe, it, expect, vi, afterEach } from "vitest";
import { fabric } from "fabric";
import { usePrefs } from "@/store/preferences";
import { mosaic } from "./PixelateTool";
import { ToolManager } from "./ToolManager";
import type { Tool } from "@/types";

const initial = usePrefs.getState();
afterEach(() => usePrefs.setState(initial, true));

function draw(tool: Tool, enabled: boolean) {
  usePrefs.setState({ outlines: { [tool]: enabled } });
  const add = vi.fn();
  const canvas = {
    add,
    remove: vi.fn(),
    renderAll: vi.fn(),
    requestRenderAll: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
    forEachObject: vi.fn(),
    toJSON: () => ({}),
    getPointer: vi.fn().mockReturnValueOnce({ x: 5, y: 5 }).mockReturnValue({ x: 150, y: 100 }),
  } as unknown as fabric.Canvas;
  const manager = new ToolManager(canvas);
  manager.setTool(tool, "#ff0000", 4);
  const ev = { e: {} } as fabric.IEvent<Event>;
  manager.onMouseDown(ev, "#ff0000", 4);
  manager.onMouseUp(ev, "#ff0000", 4);
  return add.mock.calls.at(-1)?.[0] as fabric.Object;
}

describe("annotation appearance", () => {
  it.each(["arrow", "rect", "ellipse"] as const)("toggles the extra path for %s", (tool) => {
    const group = draw(tool, true) as fabric.Group;
    expect(group.getObjects().map((o) => o.stroke)).toEqual(["white", "#ff0000"]);
    const plain = draw(tool, false);
    const strokes = plain instanceof fabric.Group ? plain.getObjects() : [plain];
    expect(strokes.map((o) => o.stroke)).toEqual(["#ff0000"]);
  });
  it("toggles the highlight border", () => {
    expect(draw("highlight", true).strokeWidth).toBe(2);
    expect(draw("highlight", false).strokeWidth).toBe(0);
  });
  it("averages every sample, including partial blocks", () => {
    const data = Uint8ClampedArray.from([0, 100, 255, 255, 100, 0, 255, 255, 200, 0, 20, 255]);
    mosaic({ data, width: 3, height: 1 } as ImageData, 2);
    expect([...data]).toEqual([50, 50, 255, 255, 50, 50, 255, 255, 200, 0, 20, 255]);
  });
});
