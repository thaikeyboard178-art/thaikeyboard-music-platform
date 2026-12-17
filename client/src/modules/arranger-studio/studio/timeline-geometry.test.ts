import { describe, expect, it } from "vitest";
import { contentX, followScroll, measureHead, pxToTick, tickToPx } from "./timeline-geometry";

const barTicks = 1920;

describe("timeline geometry (R20F)", () => {
  it("converts tick to pixel and back at every zoom", () => {
    for (const pxPerBar of [24, 48, 80, 96, 160, 333]) {
      for (const tick of [0, 480, 960, 1920, 3840 + 480, 19200]) {
        expect(pxToTick(tickToPx(tick, barTicks, pxPerBar), barTicks, pxPerBar)).toBeCloseTo(tick, 6);
      }
      expect(tickToPx(barTicks, barTicks, pxPerBar)).toBe(pxPerBar);
    }
  });

  it("never gives a negative tick", () => {
    expect(pxToTick(-30, barTicks, 80)).toBe(0);
  });

  it("puts the playhead the name-column width plus the lane offset from the content edge", () => {
    for (const head of [208, 150, 120, 0]) {
      expect(contentX(head, 0, barTicks, 64)).toBe(head);
      expect(contentX(head, barTicks * 2, barTicks, 64)).toBe(head + 128);
    }
  });

  it("follows the playhead only when it leaves the visible lane area", () => {
    const box = { scrollLeft: 0, clientWidth: 390 };
    expect(followScroll(box, 150, 150 + 100)).toBeUndefined();
    expect(followScroll(box, 150, 150 + 300)).toBe(300 - 80);
    expect(followScroll({ scrollLeft: 400, clientWidth: 390 }, 150, 150 + 100)).toBe(Math.max(0, 100 - 80));
    for (const head of [208, 150]) expect(followScroll({ scrollLeft: 0, clientWidth: 900 }, head, head + 10)).toBeUndefined();
  });

  it("reads the name column width from the rendered element, never from a copy", () => {
    const column = { getBoundingClientRect: () => ({ width: 150 }), offsetWidth: 150 } as unknown as HTMLElement;
    const root = { querySelector: (selector: string) => (selector === ".as-ta-head" ? column : null) } as unknown as Element;
    expect(measureHead(root)).toBe(150);
    expect(measureHead(null, 208)).toBe(208);
    expect(measureHead({ querySelector: () => null } as unknown as Element)).toBe(0);
  });
});
