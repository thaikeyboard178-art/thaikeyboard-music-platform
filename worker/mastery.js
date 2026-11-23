import { NOTE_CURRICULUM_VERSION } from "../client/src/modules/note-reading/curriculum.ts";
import { exams, SCORING_VERSION } from "../shared/scoring/v1.js";

export const MASTERY_VERSION = 1;
const percent = value => Math.round(value * 100) / 100;
const average = values =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

export function evaluateLevel(history) {
  const recent = history.slice(0, 5);
  const count = recent.length;
  if (!count)
    return {
      score: null,
      confidence: "insufficient",
      status: null,
      trend: null,
      trendDelta: null,
    };
  const values = recent.map(row => row.evidence * 100);
  const totalWeight = recent.reduce((sum, _, i) => sum + 5 - i, 0);
  const weighted =
    values.reduce((sum, value, i) => sum + value * (5 - i), 0) / totalWeight;
  const score = percent(weighted);
  if (count < 5)
    return {
      score,
      confidence: count < 3 ? "insufficient" : "evaluating",
      status: null,
      trend: null,
      trendDelta: null,
    };
  const delta = average(values.slice(0, 2)) - average(values.slice(2));
  const trend =
    delta >= 5 - 1e-10
      ? "improving"
      : delta <= -5 + 1e-10
        ? "attention"
        : "stable";
  const status =
    weighted >= 85
      ? "mastered"
      : weighted >= 70
        ? "solid"
        : weighted >= 50
          ? "developing"
          : "reinforce";
  return {
    score,
    confidence: "sufficient",
    status,
    trend,
    trendDelta: percent(delta),
  };
}

export function summarizeMasteryLevels(levels) {
  const mastered = levels.filter(level => level.status === "mastered");
  const firstGap = levels.findIndex(level => level.status !== "mastered");
  const continuousMasteredLevel = firstGap < 0 ? levels.length : firstGap;
  const denominator = levels.reduce((sum, level) => sum + level.level, 0);
  const numerator = mastered.reduce(
    (sum, level) => sum + (level.score ?? 0) * level.level,
    0
  );
  return {
    highestMasteredLevel: mastered.reduce(
      (highest, level) => Math.max(highest, level.level),
      0
    ),
    continuousMasteredLevel,
    hasMasteredLevel: mastered.length > 0,
    leaderboardScore: denominator ? numerator / denominator : 0,
  };
}

export async function readMastery(db, owner) {
  const { results } = await db
    .prepare(
      `
    WITH verified AS (
      SELECT id, exam, level, finalized_at AS date,
        CASE WHEN exam='tap-rhythm' THEN json_extract(settlement,'$.accuracy') / 100.0
          WHEN json_type(settlement,'$.correct')='integer' AND json_type(settlement,'$.skipped')='integer'
            AND json_type(settlement,'$.total')='integer' AND json_extract(settlement,'$.total')>0
            AND json_extract(settlement,'$.correct')>=0 AND json_extract(settlement,'$.skipped')>=0
            AND json_extract(settlement,'$.correct')+json_extract(settlement,'$.skipped')<=json_extract(settlement,'$.total')
          THEN MAX(0.0,(json_extract(settlement,'$.correct')-0.5*json_extract(settlement,'$.skipped'))/json_extract(settlement,'$.total'))
        END AS evidence
      FROM scored_sessions
      WHERE user_id=? AND finalized_at IS NOT NULL
        AND exam IN ('note-reading','rhythm-quiz','chord-visual','chord-ear','pitch-visual','pitch-ear','tap-rhythm')
        AND level BETWEEN 1 AND CASE WHEN exam='pitch-visual' THEN 5 ELSE 6 END
        AND (exam!='note-reading' OR json_extract(configuration,'$.curriculumVersion')=?)
        AND json_extract(settlement,'$.completed')=1
        AND json_extract(settlement,'$.reason')='eligible'
        AND json_extract(settlement,'$.scoringVersion')=?
        AND (exam!='tap-rhythm' OR json_type(settlement,'$.accuracy') IN ('real','integer'))
    ), ranked AS (
      SELECT *, COUNT(*) OVER (PARTITION BY exam,level) AS count,
        ROW_NUMBER() OVER (PARTITION BY exam,level ORDER BY date DESC,id DESC) AS position
      FROM verified WHERE evidence BETWEEN 0 AND 1
    )
    SELECT exam,level,date,evidence,count FROM ranked WHERE position<=20 ORDER BY exam,level,position
  `
    )
    .bind(owner, NOTE_CURRICULUM_VERSION, SCORING_VERSION)
    .all();

  return {
    version: MASTERY_VERSION,
    exams: Object.entries(exams).map(([exam, definition]) => {
      const levels = Array.from({ length: definition.levels }, (_, i) => {
        const level = i + 1;
        const rows = results.filter(
          row => row.exam === exam && row.level === level
        );
        const count = rows[0]?.count ?? 0;
        return {
          level,
          count,
          ...evaluateLevel(rows),
          history: rows.map(({ date, evidence }) => ({ date, evidence })),
        };
      });
      return {
        exam,
        ...summarizeMasteryLevels(levels),
        levels,
      };
    }),
  };
}
