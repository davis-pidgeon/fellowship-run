import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { baseCrownClipPolygon, toCssClipPolygon } from "./figure";
import { composeFigure } from "./composeFigure";

describe("baseCrownClipPolygon", () => {
  it("returns normalized [0..1] polygon points for rohan-helm on non-eowyn heroes", () => {
    for (const hero of ["frodo", "sam", "aragorn", "legolas", "gimli", "gandalf", "boromir", "merry", "pippin", "arwen"]) {
      const poly = baseCrownClipPolygon(hero, { head: "rohan-helm" });
      expect(poly).not.toBeNull();
      expect(poly!.length).toBeGreaterThanOrEqual(6);
      for (const [x, y] of poly!) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(1);
      }
      expect(toCssClipPolygon(poly!)).toMatch(/^polygon\(.*%\)$/);
    }
  });

  it("returns null when no crown mask applies", () => {
    expect(baseCrownClipPolygon("eowyn", { head: "rohan-helm" })).toBeNull();
    expect(baseCrownClipPolygon("aragorn", { head: "dwarven-helm" })).toBeNull();
    expect(baseCrownClipPolygon("aragorn", {})).toBeNull();
  });
});

describe("composeFigure crown clipping", () => {
  const OriginalImage = globalThis.Image;

  beforeEach(() => {
    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      private _src = "";
      set src(v: string) {
        this._src = v;
        queueMicrotask(() => this.onload?.());
      }
      get src() {
        return this._src;
      }
    }
    vi.stubGlobal("Image", MockImage);
  });

  afterEach(() => {
    vi.stubGlobal("Image", OriginalImage);
    vi.restoreAllMocks();
  });

  it("clips the canvas around the base layer when rohan-helm is equipped and restores before drawing overlays", async () => {
    const calls: string[] = [];
    const mockCtx = {
      save: vi.fn(() => calls.push("save")),
      beginPath: vi.fn(() => calls.push("beginPath")),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(() => calls.push("closePath")),
      clip: vi.fn(() => calls.push("clip")),
      drawImage: vi.fn((img: { src: string }) => calls.push(`draw:${img.src}`)),
      restore: vi.fn(() => calls.push("restore")),
    };
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      if (tag === "canvas") {
        return {
          width: 0,
          height: 0,
          getContext: () => mockCtx,
          toDataURL: () => "data:image/png;base64,MOCK_CLIPPED",
        } as unknown as HTMLCanvasElement;
      }
      return origCreate(tag);
    });

    const out = await composeFigure("boromir", { head: "rohan-helm", body: "elven-cloak" });
    expect(out).toBe("data:image/png;base64,MOCK_CLIPPED");
    expect(calls).toEqual([
      "save",
      "beginPath",
      "closePath",
      "clip",
      "draw:/sprites/boromir.png",
      "restore",
      "draw:/collectables/overlays/boromir/body__elven-cloak.png",
      "draw:/collectables/overlays/boromir/head__rohan-helm.png",
    ]);
  });

  it("draws without clipping when unequipped or wearing non-masked headgear", async () => {
    const save = vi.fn();
    const clip = vi.fn();
    const drawImage = vi.fn();
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      if (tag === "canvas") {
        return {
          width: 0,
          height: 0,
          getContext: () => ({ save, clip, drawImage }),
          toDataURL: () => "data:image/png;base64,MOCK_PLAIN",
        } as unknown as HTMLCanvasElement;
      }
      return origCreate(tag);
    });

    const out = await composeFigure("boromir", { head: "dwarven-helm" });
    expect(out).toBe("data:image/png;base64,MOCK_PLAIN");
    expect(save).not.toHaveBeenCalled();
    expect(clip).not.toHaveBeenCalled();
    expect(drawImage).toHaveBeenCalledTimes(2);
  });
});
