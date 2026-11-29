import { SCORING_VERSION } from "../shared/scoring/v1.js";

export async function xpSummary(db, owner) {
  const where = owner ? "WHERE user_id=?" : "WHERE user_id IS NOT NULL";
  const args = owner ? [owner] : [];
  const [counts, practice, skills] = await db.batch([
    db
      .prepare(
        `SELECT COUNT(*) FILTER (WHERE finalized_at IS NOT NULL) AS scored,
      COUNT(*) FILTER (WHERE json_extract(settlement,'$.completed')=1) AS completed,
      COALESCE(SUM(json_extract(settlement,'$.earnedXP')),0) AS xp,
      COUNT(*) FILTER (WHERE exam='tap-rhythm' AND revision=1 AND finalized_at IS NULL) AS tapPending,
      COUNT(*) FILTER (WHERE exam='tap-rhythm' AND json_extract(settlement,'$.reason') IN ('invalid-tap','too-early')) AS tapFailed
      FROM scored_sessions ${where}`
      )
      .bind(...args),
    db
      .prepare(
        `SELECT COUNT(*) FILTER (WHERE json_extract(configuration,'$.learningMode')='practice') AS practice,
        COUNT(*) FILTER (WHERE mode='tap-graded' AND json_extract(configuration,'$.learningMode')='tap-preview') AS tapPreview
        FROM practice_sessions ${where} AND scoring_version != ?`
      )
      .bind(...args, SCORING_VERSION),
    db
      .prepare(
        `SELECT exam,level,COUNT(*) AS sessions,
      SUM(json_extract(settlement,'$.earnedXP')) AS xp,
      MAX(CASE WHEN json_extract(settlement,'$.completed')=1 THEN json_extract(settlement,'$.sessionScore') END) AS best
      FROM scored_sessions ${where} AND finalized_at IS NOT NULL GROUP BY exam,level ORDER BY exam,level`
      )
      .bind(...args),
  ]);
  return {
    ...counts.results[0],
    ...practice.results[0],
    skills: skills.results,
  };
}

export function historyXP(prefix = "") {
  const config = prefix + "configuration";
  const details = prefix + "details";
  const version = prefix + "scoring_version";
  const official = version + "='unified-xp-v1'";
  return `CASE WHEN ${official} THEN 'scored'
    WHEN json_extract(${config},'$.learningMode') IN ('practice','tap-preview')
    THEN json_extract(${config},'$.learningMode') ELSE 'legacy' END AS learningMode,
    CASE WHEN ${official} THEN json_extract(${config},'$.exam') END AS exam,
    CASE WHEN ${official} THEN json_extract(${details},'$.xp.earnedXP') END AS earnedXP,
    CASE WHEN ${official} THEN json_extract(${details},'$.xp.sessionScore') END AS sessionScore`;
}
