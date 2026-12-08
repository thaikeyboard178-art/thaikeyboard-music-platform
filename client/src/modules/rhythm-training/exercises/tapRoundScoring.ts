import {
  matchTapRhythm,
  type TapEvaluation,
  type TapMatchInput,
} from "./tapMatcher";
import type { TapTarget } from "./tapRhythm";

export type TapRoundNumber = 1 | 2;

export type TapRoundInput = Readonly<{
  roundNumber: TapRoundNumber;
  skipped: boolean;
  taps: readonly TapMatchInput[];
}>;

export type TapRoundNoteResult = Readonly<{
  targetIndex: number;
  targetId: string;
  targetTick: number;
  matchStatus: "matched" | "early" | "late" | "missing";
  tapSequence: number | null;
  actualOffsetMs: number | null;
  errorMs: number | null;
  referenceIntervalMs: number | null;
  deviationPercent: number | null;
  direction: "early" | "late" | "exact" | null;
  noteAccuracyPercent: number | null;
}>;

export type TapRoundResult = Readonly<{
  roundNumber: TapRoundNumber;
  status: "played" | "skipped" | "unplayed";
  taps: readonly TapMatchInput[];
  evaluation: TapEvaluation | null;
  noteResults: readonly TapRoundNoteResult[];
  accuracyPercent: number | null;
  missedTargetCount: number;
  extraTapCount: number;
}>;

export type TapTwoRoundScore = Readonly<{
  rounds: readonly [TapRoundResult, TapRoundResult];
  overallAccuracyPercent: number | null;
  scoreOutOfTen: number | null;
  roundsPlayed: number;
  roundsSkipped: number;
  missedTargetCount: number;
  extraTapCount: number;
}>;

function fail(message: string): never {
  throw new RangeError(message);
}

export type TapRelativeDeviation = Readonly<{
  referenceIntervalMs: number | null;
  deviationPercent: number | null;
  direction: "early" | "late" | "exact" | null;
}>;

/** Calculate display/accuracy deviation from the matcher-assigned signed error. */
export function calculateTapRelativeDeviation(
  targets: readonly TapTarget[],
  targetIndex: number,
  errorMs: number,
  canonicalPulseMs: number | null
): TapRelativeDeviation {
  const target = targets[targetIndex];
  if (
    !target ||
    !Number.isFinite(target.offsetMs) ||
    !Number.isFinite(errorMs)
  ) {
    return Object.freeze({
      referenceIntervalMs: null,
      deviationPercent: null,
      direction: null,
    });
  }
  const previous = targets[targetIndex - 1];
  const next = targets[targetIndex + 1];
  const left = previous
    ? target.offsetMs - previous.offsetMs
    : next
      ? next.offsetMs - target.offsetMs
      : canonicalPulseMs;
  const right = next
    ? next.offsetMs - target.offsetMs
    : previous
      ? target.offsetMs - previous.offsetMs
      : canonicalPulseMs;
  const isPositiveFinite = (
    value: number | null | undefined
  ): value is number =>
    typeof value === "number" && Number.isFinite(value) && value > 0;
  const chosen =
    errorMs < 0
      ? left
      : errorMs > 0
        ? right
        : isPositiveFinite(left)
          ? left
          : right;
  if (!isPositiveFinite(chosen)) {
    return Object.freeze({
      referenceIntervalMs: null,
      deviationPercent: null,
      direction: null,
    });
  }
  const deviationPercent = errorMs === 0 ? 0 : (100 * errorMs) / (chosen / 2);
  if (!Number.isFinite(deviationPercent)) {
    return Object.freeze({
      referenceIntervalMs: null,
      deviationPercent: null,
      direction: null,
    });
  }
  return Object.freeze({
    referenceIntervalMs: chosen,
    deviationPercent: deviationPercent === 0 ? 0 : deviationPercent,
    direction:
      deviationPercent < 0 ? "early" : deviationPercent > 0 ? "late" : "exact",
  });
}

function targetNotes(
  targets: readonly TapTarget[],
  evaluation: TapEvaluation,
  taps: readonly TapMatchInput[],
  canonicalPulseMs: number | null
): readonly TapRoundNoteResult[] {
  const tapBySequence = new Map(taps.map(tap => [tap.sequence, tap]));
  return Object.freeze(
    evaluation.targetResults.map(result => {
      const target = targets[result.targetIndex];
      if (!target || target.id !== result.targetId) {
        return Object.freeze({
          targetIndex: result.targetIndex,
          targetId: result.targetId,
          targetTick: -1,
          matchStatus: result.status,
          tapSequence: result.tapSequence,
          actualOffsetMs: null,
          errorMs: result.errorMs,
          referenceIntervalMs: null,
          deviationPercent: null,
          direction: null,
          noteAccuracyPercent: null,
        });
      }
      if (result.status === "missing" || result.tapSequence === null) {
        return Object.freeze({
          targetIndex: result.targetIndex,
          targetId: target.id,
          targetTick: target.tick,
          matchStatus: "missing" as const,
          tapSequence: null,
          actualOffsetMs: null,
          errorMs: null,
          referenceIntervalMs: null,
          deviationPercent: null,
          direction: null,
          noteAccuracyPercent: 0,
        });
      }

      const tap = tapBySequence.get(result.tapSequence);
      const errorMs = result.errorMs;
      const relative =
        tap &&
        Number.isFinite(tap.offsetMs) &&
        Number.isFinite(target.offsetMs) &&
        errorMs !== null &&
        Number.isFinite(errorMs)
          ? calculateTapRelativeDeviation(
              targets,
              result.targetIndex,
              errorMs,
              canonicalPulseMs
            )
          : Object.freeze({
              referenceIntervalMs: null,
              deviationPercent: null,
              direction: null,
            });
      const normalizedDeviation = relative.deviationPercent;
      const interval = relative.referenceIntervalMs;
      const direction = relative.direction;
      const noteAccuracyPercent =
        normalizedDeviation === null
          ? null
          : Math.max(0, Math.min(100, 100 - Math.abs(normalizedDeviation)));
      return Object.freeze({
        targetIndex: result.targetIndex,
        targetId: target.id,
        targetTick: target.tick,
        matchStatus: result.status,
        tapSequence: result.tapSequence,
        actualOffsetMs:
          tap && Number.isFinite(tap.offsetMs) ? tap.offsetMs : null,
        errorMs,
        referenceIntervalMs: interval,
        deviationPercent: normalizedDeviation,
        direction,
        noteAccuracyPercent,
      });
    })
  );
}

function mean(values: readonly number[]): number {
  return values.reduce(
    (average, value, index) => average + (value - average) / (index + 1),
    0
  );
}

/**
 * Finalizes one round using the same production matcher and note-accuracy rules
 * as the complete two-round score, with the other slot explicitly excluded.
 */
export function calculateTapRoundResult(
  targets: readonly TapTarget[],
  round: TapRoundInput,
  canonicalPulseMs: number | null,
  penalizeExtras = false
): TapRoundResult {
  const otherRound: TapRoundInput = Object.freeze({
    roundNumber: round.roundNumber === 1 ? 2 : 1,
    skipped: true,
    taps: Object.freeze([]),
  });
  const inputs: readonly [TapRoundInput, TapRoundInput] =
    round.roundNumber === 1 ? [round, otherRound] : [otherRound, round];
  return calculateTapTwoRoundScore(targets, inputs, canonicalPulseMs, penalizeExtras).rounds[
    round.roundNumber - 1
  ];
}

/**
 * Uses the production ordered matcher independently for each real round; note
 * scores consume its target-to-sequence pairing and original signed timing error.
 */
export function calculateTapTwoRoundScore(
  targets: readonly TapTarget[],
  rounds: readonly TapRoundInput[],
  canonicalPulseMs: number | null,
  penalizeExtras = false
): TapTwoRoundScore {
  if (
    rounds.length !== 2 ||
    rounds[0]?.roundNumber !== 1 ||
    rounds[1]?.roundNumber !== 2
  ) {
    fail("A Tap attempt must contain exactly round 1 and round 2.");
  }
  if (
    canonicalPulseMs !== null &&
    (!Number.isFinite(canonicalPulseMs) || canonicalPulseMs <= 0)
  ) {
    canonicalPulseMs = null;
  }

  const scoredRounds = rounds.map(input => {
    if (input.skipped) {
      return Object.freeze({
        roundNumber: input.roundNumber,
        status: "skipped" as const,
        taps: Object.freeze([]) as readonly TapMatchInput[],
        evaluation: null,
        noteResults: Object.freeze([]) as readonly TapRoundNoteResult[],
        accuracyPercent: null,
        missedTargetCount: 0,
        extraTapCount: 0,
      });
    }
    if (input.taps.length === 0) {
      return Object.freeze({
        roundNumber: input.roundNumber,
        status: "unplayed" as const,
        taps: Object.freeze([]) as readonly TapMatchInput[],
        evaluation: null,
        noteResults: Object.freeze([]) as readonly TapRoundNoteResult[],
        accuracyPercent: null,
        missedTargetCount: 0,
        extraTapCount: 0,
      });
    }
    const taps = Object.freeze(
      input.taps.map(tap => Object.freeze({ ...tap }))
    );
    const evaluation = matchTapRhythm(targets, taps);
    const noteResults = targetNotes(
      targets,
      evaluation,
      taps,
      canonicalPulseMs
    );
    const noteAccuracies = noteResults.map(row => row.noteAccuracyPercent);
    const accuracyPercent =
      noteAccuracies.length === 0 ||
      noteAccuracies.some(value => value === null)
        ? null
        : Math.max(0, mean(noteAccuracies as number[]) -
          (penalizeExtras ? 100 * evaluation.extra / noteAccuracies.length : 0));
    return Object.freeze({
      roundNumber: input.roundNumber,
      status: "played" as const,
      taps,
      evaluation,
      noteResults,
      accuracyPercent,
      missedTargetCount: evaluation.missing,
      extraTapCount: evaluation.extra,
    });
  });

  const tuple = scoredRounds as unknown as readonly [
    TapRoundResult,
    TapRoundResult,
  ];
  const played = tuple.filter(round => round.status === "played");
  const allNoteAccuracies = played.flatMap(round =>
    round.noteResults.map(row => row.noteAccuracyPercent)
  );
  const overallAccuracyPercent =
    played.length === 0 ||
    allNoteAccuracies.length === 0 ||
    allNoteAccuracies.some(value => value === null)
      ? null
      : penalizeExtras
        ? Math.max(0, mean(allNoteAccuracies as number[]) -
            100 * played.reduce((sum, round) => sum + round.extraTapCount, 0) / allNoteAccuracies.length)
        : mean(allNoteAccuracies as number[]);
  const roundsSkipped = tuple.filter(round => round.status === "skipped").length;
  const scoreOutOfTen =
    overallAccuracyPercent === null
      ? null
      : Math.max(0, Math.min(10, Math.round(overallAccuracyPercent / 10)));

  return Object.freeze({
    rounds: Object.freeze(tuple) as readonly [TapRoundResult, TapRoundResult],
    overallAccuracyPercent,
    scoreOutOfTen,
    roundsPlayed: played.length,
    roundsSkipped,
    missedTargetCount: tuple.reduce(
      (total, round) => total + round.missedTargetCount,
      0
    ),
    extraTapCount: tuple.reduce(
      (total, round) => total + round.extraTapCount,
      0
    ),
  });
}
