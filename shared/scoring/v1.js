export const SCORING_VERSION = "unified-xp-v1";
export const EXAM_LENGTH = 10;
export const exams = {
  "note-reading": {
    module: "note-reading",
    label: "Đọc nốt nhạc",
    mode: "challenge",
    levels: 6,
  },
  "rhythm-quiz": {
    module: "rhythm-training",
    label: "Rhythm Quiz",
    mode: "rhythm-quiz",
    levels: 6,
  },
  "chord-visual": {
    module: "chord-recognition",
    label: "Chord Visual",
    mode: "visual",
    levels: 6,
  },
  "chord-ear": {
    module: "chord-recognition",
    label: "Chord Ear",
    mode: "ear",
    levels: 6,
  },
  "pitch-visual": {
    module: "pitch-interval",
    label: "Pitch & Interval Visual",
    mode: "visual",
    levels: 5,
  },
  "pitch-ear": {
    module: "pitch-interval",
    label: "Pitch & Interval Ear",
    mode: "ear",
    levels: 6,
  },
  "tap-rhythm": {
    module: "rhythm-training",
    label: "Tap Rhythm",
    mode: "tap-graded",
    levels: 6,
  },
};

export function scoreSession({
  level,
  mode,
  completed,
  verified,
  rawAccuracy,
  total,
  correct,
  skipped,
}) {
  const maxXP =
    Number.isInteger(level) && level >= 1 && level <= 6 ? 20 * level : null;
  const validCounts =
    total > 0 &&
    [total, correct, skipped].every(Number.isSafeInteger) &&
    correct >= 0 &&
    skipped >= 0 &&
    correct + skipped <= total;
  const quality =
    rawAccuracy === undefined
      ? validCounts
        ? (correct - 0.5 * skipped) / total
        : null
      : Number.isFinite(rawAccuracy) && rawAccuracy >= 0 && rawAccuracy <= 100
        ? rawAccuracy / 100
        : null;
  const sessionScore =
    mode === "scored" && maxXP !== null && quality !== null
      ? maxXP * quality
      : null;
  const reason =
    mode !== "scored"
      ? "practice"
      : sessionScore === null
        ? "invalid-data"
        : !completed
          ? "incomplete"
          : !verified
            ? "unverified"
            : "eligible";
  // Round only the awarded XP, after flooring negative awards at zero.
  return {
    maxXP,
    quality,
    sessionScore,
    earnedXP: reason === "eligible" ? Math.round(Math.max(0, sessionScore)) : 0,
    reason,
    scoringVersion: SCORING_VERSION,
  };
}
