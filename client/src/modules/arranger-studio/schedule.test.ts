import { describe, expect, it } from "vitest";
import { acousticPop } from "./acoustic-pop";
import { compileArrangement, positionAt } from "./arrangement";
import { demoProject } from "./demo-projects";
import { PPQ } from "./model";
import { PlaybackSchedule, secondsPerTick } from "./schedule";

const score = compileArrangement(acousticPop, demoProject("C", "global"));
const bar = 4 * PPQ;

describe("look-ahead playback stream", () => {
  it("simulates 100 loop cycles on one clock with zero tick drift and each on/off pair once", () => {
    const loop = { startTick: 7 * bar, endTick: 9 * bar };
    const plan = new PlaybackSchedule(score, loop.startTick, loop);
    const period = loop.endTick - loop.startTick;
    const count = 100;
    const seenOn = new Set<string>();
    const seenOff = new Set<string>();
    const lastTick = period * count;
    const seconds = secondsPerTick(84);
    const first = plan.between(0, period);
    let through = 0;
    for (let clock = 0; through < lastTick; clock += 0.025) {
      const next = Math.min(lastTick, (clock + 0.12) / seconds);
      for (const occurrence of plan.between(through, next)) {
        const key = `${occurrence.cycle}/${occurrence.event.id}`;
        expect(seenOn.has(key)).toBe(false);
        expect(seenOff.has(key)).toBe(false);
        seenOn.add(key);
        seenOff.add(key);
        const original = first.find(o => o.event.id === occurrence.event.id)!;
        expect(occurrence.start - original.start).toBe(occurrence.cycle * period);
        expect(occurrence.end).toBeGreaterThan(occurrence.start);
        expect(occurrence.end).toBeLessThanOrEqual((occurrence.cycle + 1) * period);
      }
      through = next;
    }
    expect(seenOn.size).toBe(first.length * count);
    expect(seenOff.size).toBe(first.length * count);
    expect(plan.position(lastTick)).toBe(loop.startTick);
  });

  it("seeks inside the actual song phase and keeps a partial first turn before normal loop cycles", () => {
    const loop = { startTick: 6 * bar, endTick: 8 * bar };
    const seek = 7 * bar + PPQ / 2 + 12;
    const plan = new PlaybackSchedule(score, seek, loop);
    expect(positionAt(score, plan.position(0)).chord.rawSymbol).toBe("F/A");
    expect(plan.firstLength).toBe(loop.endTick - seek);
    expect(plan.position(plan.firstLength)).toBe(loop.startTick);
    expect(plan.between(0, 1).every(o => o.start === 0 && o.event.kind === "note")).toBe(true);
  });

  it("loops the entire song, including Intro, and anchors to another tempo at the same tick", () => {
    const loop = { startTick: 0, endTick: score.durationTicks };
    const plan = new PlaybackSchedule(score, 0, loop);
    for (const bpm of [60, 84, 132]) {
      const tick = (score.durationTicks * secondsPerTick(bpm)) / secondsPerTick(bpm);
      expect(plan.position(Math.round(tick))).toBe(0);
    }
    const resumeTick = plan.position(bar * 8.25);
    const resumed = new PlaybackSchedule(score, resumeTick, loop);
    expect(resumed.position(0)).toBe(resumeTick);
  });
});
