export type ExamId =
  | "note-reading"
  | "rhythm-quiz"
  | "chord-visual"
  | "chord-ear"
  | "pitch-visual"
  | "pitch-ear"
  | "tap-rhythm";
export const SCORING_VERSION: string;
export const EXAM_LENGTH: number;
export const exams: Record<
  ExamId,
  { module: string; label: string; mode: string; levels: number }
>;
export type XPResult = {
  maxXP: number | null;
  quality: number | null;
  sessionScore: number | null;
  earnedXP: number;
  reason: string;
  scoringVersion: string;
};
export function scoreSession(input: {
  level: number;
  mode: "practice" | "scored";
  completed: boolean;
  verified: boolean;
  rawAccuracy?: number | null;
  total?: number;
  correct?: number;
  skipped?: number;
}): XPResult;
