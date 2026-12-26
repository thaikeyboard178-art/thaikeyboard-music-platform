import { describe, expect, it } from "vitest";
import { generateTapRhythmExercise } from "../exercises/tapRhythm";
import { engraveSimpleTapPattern } from "../notation/simpleMeterEngraving";
import type { RhythmMeter, RhythmPattern, RhythmSegment } from "../types";
import { getTapBars, getTapFocuses, getTapMeters } from "../ui/learnerConfiguration";
import { hasPointlessTie } from "./tiePurpose";

type Written = readonly [denominator: 1 | 2 | 4 | 8 | 16, dots?: 0 | 1, tied?: boolean];

function pattern(meter: RhythmMeter, ...bars: readonly (readonly Written[])[]): RhythmPattern {
  return {
    id: "tie-purpose",
    meter,
    tempo: { pulseBpm: 80 },
    measures: bars.map((bar, barIndex) => ({
      id: `m${barIndex}`,
      segments: bar.map(([denominator, dots = 0, tied], index): RhythmSegment => ({
        id: `m${barIndex}s${index}`,
        kind: "note",
        duration: { denominator, dots },
        ...(tied ? { tieGroupId: "tie-1" } : {}),
      })),
    })),
  };
}
const fourFour = { numerator: 4, denominator: 4 } as const;
const threeEight = { numerator: 3, denominator: 8 } as const;

describe("a tie must have a job", () => {
  it("rejects sounds cut up only to show a tie", () => {
    // Owner report: dotted quarter ~ eighth ~ quarter is just a dotted half.
    expect(hasPointlessTie(pattern(fourFour, [[4, 1, true], [8, 0, true], [4, 0, true], [4]]))).toBe(true);
    expect(hasPointlessTie(pattern(fourFour, [[8, 0, true], [8, 0, true], [4], [2]]))).toBe(true);
    expect(hasPointlessTie(pattern(fourFour, [[2], [4, 0, true], [4, 0, true]]))).toBe(true);
    expect(hasPointlessTie(pattern(threeEight, [[8, 0, true], [8, 0, true], [8]]))).toBe(true);
  });

  it("accepts ties across the barline, the middle of the bar, a beat, or an unwritable length", () => {
    expect(hasPointlessTie(pattern(fourFour, [[2], [4], [4, 0, true]], [[4, 0, true], [4], [2]]))).toBe(false);
    expect(hasPointlessTie(pattern(fourFour, [[4], [4, 0, true], [4, 0, true], [4]]))).toBe(false);
    expect(hasPointlessTie(pattern(fourFour, [[8], [8, 0, true], [8, 0, true], [8], [2]]))).toBe(false);
    expect(hasPointlessTie(pattern(fourFour, [[2, 0, true], [8, 0, true], [8], [4]]))).toBe(false);
  });

  it("never shows a learner a pointless tie, in the exercise or on the staff", () => {
    for (const track of [1, 2, 3, 4, 5, 6] as const)
      for (const meter of getTapMeters(track))
        for (const focus of getTapFocuses(track, meter))
          for (const bars of getTapBars(track, meter, focus))
            for (let seed = 0; seed < 8; seed += 1) {
              const exercise = generateTapRhythmExercise({
                track, meter, focus, bars, seed: `tie-purpose-${seed}`,
              });
              const where = `${track} ${meter.numerator}/${meter.denominator} ${focus} ${bars} ${seed}`;
              expect(hasPointlessTie(exercise.pattern), where).toBe(false);
              if (meter.denominator !== 8)
                expect(hasPointlessTie(engraveSimpleTapPattern(exercise.pattern)), `staff ${where}`).toBe(false);
            }
  });
});
