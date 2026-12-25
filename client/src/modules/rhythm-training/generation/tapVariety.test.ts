import { describe, expect, it } from "vitest";
import { generateScoredTap } from "../exercises/scoredTap";
import { generateTapRhythmExercise } from "../exercises/tapRhythm";
import { notationSignature } from "../rhythm/signatures";
import { getTapBars, getTapFocuses, getTapMeters } from "../ui/learnerConfiguration";

const RUNS = 40;

describe("Tap exercises do not go round in circles", () => {
  it("writes many different two-bar exercises for every Level 4 study", () => {
    // Owner report: Level 4 ties in 2/4 gave 8 different exercises in 60.
    for (const meter of getTapMeters(4))
      for (const focus of getTapFocuses(4, meter)) {
        const seen = new Set<string>();
        const fullGrid: boolean[] = [];
        for (let seed = 0; seed < RUNS; seed += 1) {
          const { pattern } = generateTapRhythmExercise({ track: 4, meter, focus, bars: 2, seed: `variety-${seed}` });
          seen.add(notationSignature(pattern));
          for (const bar of pattern.measures)
            fullGrid.push(bar.segments.every(segment => segment.duration.denominator === 16));
        }
        const where = `${meter.numerator}/4 ${focus}`;
        expect(seen.size, where).toBeGreaterThan(RUNS * 0.9);
        expect(fullGrid.filter(Boolean).length, where).toBeLessThan(fullGrid.length * 0.2);
      }
  });

  it("puts the studied figure on every beat, not only at the start of the bar", () => {
    const beats = new Set<number>();
    for (let seed = 0; seed < 80; seed += 1) {
      const { pattern } = generateTapRhythmExercise({
        track: 4, meter: { numerator: 4, denominator: 4 }, focus: "sixteenths", bars: 1, seed: `beat-${seed}`,
      });
      let offset = 0;
      for (const { duration } of pattern.measures[0].segments) {
        if (duration.denominator === 16) beats.add(Math.floor(offset));
        offset += (4 / duration.denominator) * (duration.dots ? 1.5 : 1);
      }
    }
    expect([...beats].sort()).toEqual([0, 1, 2, 3]);
  });

  it("never offers a length that only ever gives the same exercise", () => {
    for (const track of [1, 2, 3, 4, 5] as const)
      for (const meter of getTapMeters(track))
        for (const focus of getTapFocuses(track, meter))
          for (const bars of getTapBars(track, meter, focus)) {
            const seen = new Set<string>();
            for (let seed = 0; seed < RUNS; seed += 1)
              seen.add(notationSignature(generateTapRhythmExercise({ track, meter, focus, bars, seed: `any-${seed}` }).pattern));
            expect(seen.size, `${track} ${meter.numerator}/${meter.denominator} ${focus} ${bars}`).toBeGreaterThan(3);
          }
  });

  it("still issues a valid Scored exercise for every Level", () => {
    for (const track of [1, 2, 3, 4, 5, 6] as const)
      for (let seed = 0; seed < 100; seed += 1)
        expect(generateScoredTap(track, `scored-${seed}`).targets.length).toBeGreaterThan(0);
  });
});
