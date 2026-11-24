import { deriveMeter } from "../rhythm/meters";
import type { RhythmSegment, RhythmTrack } from "../types";
import type { RhythmFocus } from "../generation/levels";
import { patternMetrics } from "../generation/generator";
import { notationSignature } from "../rhythm/signatures";
import { createTapRhythmExercise, generateTapRhythmExercise } from "./tapRhythm";

const bpms = [70, 80, 80, 70, 180, 80] as const;
const focuses: readonly RhythmFocus[] = ["rests", "basic", "combined", "integrated", "compound", "integrated"];
export const SCORED_TAP_ASSESSMENT_VERSION = 2;
export const SCORED_TAP_COUNT_IN = 2;

export function scoredTapConfiguration(track: RhythmTrack) {
  return {
    track,
    section: "assessment" as const,
    meter: track === 5 ? { numerator: 6 as const, denominator: 8 as const }
      : { numerator: 4 as const, denominator: 4 as const },
    bars: 2 as const,
    focus: focuses[track - 1],
    pulseBpm: bpms[track - 1],
  };
}

// These cells have specific musical functions and are only used to assemble
// Scored exercises. Each row fills exactly four quarter-note beats.
const snap = ["8.", "16"];
const sandwich = ["16", "8", "16"];
const eighthTriplet = ["8t", "8t", "8t"];
const quarterTriplet = ["4t", "4t", "4t"];
const sixteenths = ["16", "16", "16", "16"];
const quarter = ["4"];

function twoBarCandidate(track: 4 | 6, variant: number) {
  const first = track === 4 ? snap : eighthTriplet;
  const second = track === 4 ? sandwich : sixteenths;
  const firstBeat = variant % (track === 4 ? 4 : 2);
  const secondBeat = (variant >> (track === 4 ? 2 : 1)) % 4;
  const bars = track === 4
    ? [
        Array.from({ length: 4 }, (_, i) => i === firstBeat ? first : quarter),
        Array.from({ length: 4 }, (_, i) => i === secondBeat ? second : quarter),
      ]
    : [
        firstBeat === 0 ? [quarterTriplet, first, quarter] : [first, quarter, quarterTriplet],
        Array.from({ length: 4 }, (_, i) => i === secondBeat ? second : quarter),
      ];
  if (variant & (track === 4 ? 16 : 8)) bars.reverse();
  const configuration = scoredTapConfiguration(track);
  return createTapRhythmExercise({
    track,
    section: configuration.section,
    assessmentVersion: SCORED_TAP_ASSESSMENT_VERSION,
    pattern: {
      id: `scored-${track}-${variant}`,
      meter: configuration.meter,
      tempo: { pulseBpm: configuration.pulseBpm },
      measures: bars.map((bar, m) => ({
        id: `m${m}`,
        segments: bar.flatMap((cell, i) => cell.map((token, j): RhythmSegment => ({
          id: `m${m}-c${i}-n${j}`,
          kind: "note",
          duration: { denominator: Number.parseInt(token) as 4 | 8 | 16, dots: token.endsWith(".") ? 1 : 0 },
          ...(token.endsWith("t") ? { tupletGroup: { groupId: `t${m}-${i}`, actualNotes: 3, normalNotes: 2 } } : {}),
        }))),
      })),
    },
  });
}

export function scoredTapPatterns(track: 4 | 6) {
  return Array.from({ length: track === 4 ? 32 : 16 }, (_, variant) => twoBarCandidate(track, variant));
}

export function generateScoredTap(
  track: RhythmTrack,
  seed: string,
  avoidCanonicalSignature?: string
) {
  const config = scoredTapConfiguration(track);
  if (track === 4 || track === 6) {
    const patterns = scoredTapPatterns(track);
    const hash = Array.from(seed).reduce((value, char) => Math.imul(value ^ char.charCodeAt(0), 16777619), 2166136261) >>> 0;
    const choices = patterns.filter(exercise => notationSignature(exercise.pattern) !== avoidCanonicalSignature);
    const exercise = choices[hash % choices.length];
    const flags = patternMetrics(exercise.pattern);
    if (track === 4 ? !(flags.hasFine && flags.hasSnap && flags.hasSandwich)
      : !(flags.hasQuarterTriplets && flags.hasEighthTriplets)) {
      throw Error("Scored Tap pattern does not meet curriculum coverage.");
    }
    return exercise;
  }
  for (let attempt = 0; attempt < 32; attempt++) {
    const exercise = generateTapRhythmExercise({ ...config, seed: `${seed}-${attempt}`, avoidCanonicalSignature });
    const cells = exercise.pattern.measures.flatMap(bar=>bar.segments);
    if (track===1 && !(cells.some(s=>s.kind==="rest" && s.duration.denominator===4) && cells.some(s=>s.kind==="note"))) continue;
    if (track===2 && !["note","rest"].every(kind=>cells.some(s=>s.kind===kind && s.duration.denominator===8))) continue;
    if (track === 5) {
      const meter = exercise.pattern.meter;
      if (meter.numerator !== 6 || meter.denominator !== 8 || deriveMeter(meter).groups.join("+") !== "3+3") continue;
      // Both halves of each compound bar must contain a playable attack.
      const groupMs = 3000 * 60 / config.pulseBpm;
      if (![0,1,2,3].every(group => exercise.targets.some(t =>
        t.offsetMs >= group * groupMs - 0.001 && t.offsetMs < (group+1)*groupMs - 0.001))) continue;
    }
    if (track !== 3 || (exercise.pattern.measures.some(bar =>
      bar.segments.some(segment => segment.kind === "note" && segment.duration.dots === 1)) &&
      patternMetrics(exercise.pattern).hasTie))
      return Object.freeze({ ...exercise, assessmentVersion: SCORED_TAP_ASSESSMENT_VERSION });
  }
  throw Error("Scored Tap pattern does not meet curriculum coverage.");
}
