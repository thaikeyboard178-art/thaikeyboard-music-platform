import { describe, expect, it } from "vitest";
import { generateScoredTap, scoredTapConfiguration, scoredTapPatterns } from "./scoredTap";
import { patternMetrics } from "../generation/generator";
import { notationSignature } from "../rhythm/signatures";
import { calculateTapTwoRoundScore } from "./tapRoundScoring";

describe("Scored Tap pattern and accuracy policy", () => {
  it.each([4, 6] as const)("validates every two-bar bank pattern at L%i", track => {
    const patterns = scoredTapPatterns(track);
    expect(new Set(patterns.map(item => notationSignature(item.pattern))).size).toBe(patterns.length);
    for (const { pattern } of patterns) {
      expect(pattern.measures).toHaveLength(2);
      expect(patternMetrics(pattern)).toMatchObject(track === 4
        ? { hasFine: true, hasSnap: true, hasSandwich: true, sourceCount: 2 }
        : { hasQuarterTriplets: true, hasEighthTriplets: true, sourceCount: 2 });
    }
  });

  it.each([1, 2, 3, 4, 5, 6] as const)("keeps exact L%i settings and charges an extra only under the new policy", track => {
    const config = scoredTapConfiguration(track);
    const exercise = generateScoredTap(track, "acceptance");
    expect(exercise.pattern.meter).toEqual(config.meter);
    expect(exercise.pattern.tempo.pulseBpm).toBe(config.pulseBpm);
    expect(exercise.pattern.measures).toHaveLength(2);
    const exact = exercise.targets.map((target, sequence) => ({ sequence, offsetMs: target.offsetMs }));
    const roundOne = [...exact, { ...exact.at(-1)!, sequence: exact.length }];
    const rounds = [
      { roundNumber: 1 as const, skipped: false, taps: roundOne },
      { roundNumber: 2 as const, skipped: false, taps: exact.slice(1) },
    ];
    const legacy = calculateTapTwoRoundScore(exercise.targets, rounds, 60_000 / config.pulseBpm);
    const scored = calculateTapTwoRoundScore(exercise.targets, rounds, 60_000 / config.pulseBpm, true);
    const oneNote = 100 / exact.length;
    expect(scored.rounds[0].accuracyPercent).toBeCloseTo(100 - oneNote);
    expect(scored.rounds[1].accuracyPercent).toBeCloseTo(100 - oneNote);
    expect(scored.overallAccuracyPercent).toBeCloseTo(100 - oneNote);
    expect(legacy.overallAccuracyPercent).toBeCloseTo(100 - oneNote / 2);
    expect(scored.extraTapCount).toBe(1);
    expect(scored.missedTargetCount).toBe(1);
  });
});
