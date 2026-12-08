import { expect, it } from "vitest";
import { generateTapRhythmExercise } from "../exercises/tapRhythm";
import { notationSignature } from "../rhythm/signatures";
import { projectRhythmNotation } from "../notation/projection";
import bank from "./tapLevelSixBank.json";

it("cycles through different Level 6 attacks and preserves each study's triplet type", () => {
  for (const focus of ["eighth-triplets", "quarter-triplets", "integrated"] as const) {
    for (const numerator of [3, 4] as const) {
      for (const bars of [1, 2, 4] as const) {
        const meter = { numerator, denominator: 4 } as const;
        const count = bank[focus][numerator][bars].length;
        if (bars !== 1) expect(count).toBeGreaterThanOrEqual(50);
        const seen = new Set<string>();
        let previous: string | undefined;
        let previousAttacks: Set<number> | undefined;
        for (let index = 0; index <= count; index++) {
          const exercise = generateTapRhythmExercise({
            track: 6, focus, meter, bars, seed: `skip-${index}`,
            avoidCanonicalSignature: previous,
          });
          previous = notationSignature(exercise.pattern);
          const expected = exercise.pattern.measures.flatMap(bar =>
            bar.segments.filter(segment => segment.tupletGroup)
          );
          expect(expected).toHaveLength(3);
          if (focus !== "integrated") {
            expect(expected.every(segment =>
              segment.duration.denominator === (focus === "eighth-triplets" ? 8 : 4)
            )).toBe(true);
          }
          const attacks = new Set(exercise.targets.map(target => target.tick));
          const identity = [...attacks].join(",");
          if (index < count) expect(seen.has(identity)).toBe(false);
          else expect(identity).toBe(seen.values().next().value);
          seen.add(identity);
          if (bars !== 1 && previousAttacks) {
            const overlap = [...attacks].filter(tick => previousAttacks?.has(tick)).length;
            expect(overlap / (attacks.size + previousAttacks.size - overlap)).toBeLessThan(0.55);
          }
          const notation = projectRhythmNotation(exercise.pattern, {
            tapGroups: !(numerator === 3 && focus === "integrated"),
          });
          expect(notation.timeline.onsets).toEqual([...attacks]);
          previousAttacks = attacks;
        }
      }
    }
  }
});
