import { RequestError, json } from "./member.js";
import { scoreSession, SCORING_VERSION } from "../shared/scoring/v1.js";
import {
  generateScoredTap,
  scoredTapConfiguration,
  SCORED_TAP_COUNT_IN,
  SCORED_TAP_ASSESSMENT_VERSION,
} from "../client/src/modules/rhythm-training/exercises/scoredTap.ts";
import { calculateTapTwoRoundScore } from "../client/src/modules/rhythm-training/exercises/tapRoundScoring.ts";
import {
  createTapAttemptPlan,
  TAP_COUNT_IN_BARS,
} from "../client/src/modules/rhythm-training/audio/tapPlan.ts";
import {
  deriveMeter,
  ticksToSeconds,
} from "../client/src/modules/rhythm-training/rhythm/meters.ts";
import { policyForLevel } from "../client/src/modules/rhythm-training/generation/levels.ts";
import {
  getTapFocuses,
  getTapMeters,
  getTapSections,
  getTapTempoBand,
} from "../client/src/modules/rhythm-training/ui/learnerConfiguration.ts";

const exam = "tap-rhythm";
const windowSlackMs = 0.1;
const networkSlackMs = 1000;
const expiryMs = 24 * 60 * 60 * 1000;
const bad = () =>
  new RequestError(400, "Dữ liệu xác minh Tap Rhythm không hợp lệ.");
const conflict = () =>
  new RequestError(409, "Thông tin phiên Tap Rhythm đã được xác lập.");
const missing = () => new RequestError(404, "Không tìm thấy phiên Tap Rhythm.");

const only = (value, fields) =>
  value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.keys(value).length === fields.length &&
  fields.every(key => Object.hasOwn(value, key));

function tapConfig(c) {
  if (
    !only(c, ["track", "section", "meter", "bars", "focus", "pulseBpm"]) ||
    !Number.isInteger(c.track) ||
    c.track < 1 ||
    c.track > 6 ||
    !only(c.meter, ["numerator", "denominator"]) ||
    ![1, 2, 4].includes(c.bars)
  )
    throw bad();
  const meter = getTapMeters(c.track).find(
    m =>
      m.numerator === c.meter.numerator && m.denominator === c.meter.denominator
  );
  if (
    !meter ||
    !getTapSections(c.track).includes(c.section) ||
    // Setup can retain the Level default even when the meter-specific
    // selector omits it. The unchanged generator still validates the pattern.
    (!getTapFocuses(c.track, meter).includes(c.focus) &&
      (c.track === 6 || c.focus !== policyForLevel(c.track).defaultFocus))
  )
    throw bad();
  const { min, max } = getTapTempoBand(c.track, meter);
  if (!Number.isInteger(c.pulseBpm) || c.pulseBpm < min || c.pulseBpm > max)
    throw bad();
  // Fixed property order makes identical start retries easy to compare.
  return {
    track: c.track,
    section: c.section,
    meter,
    bars: c.bars,
    focus: c.focus,
    pulseBpm: c.pulseBpm,
  };
}

async function get(db, id) {
  return db
    .prepare("SELECT * FROM scored_sessions WHERE id=?")
    .bind(id)
    .first();
}

async function issue(db, owner, body) {
  if (!only(body, ["id", "configuration", "avoid"])) throw bad();
  const configuration = tapConfig(body.configuration);
  // This hint preserves the existing no-repeat behavior. It cannot replace
  // the pattern, target onsets, seed, tempo or scoring settings.
  const avoid = body.avoid;
  if (avoid !== null && (typeof avoid !== "string" || avoid.length > 4096))
    throw bad();
  let row = await get(db, body.id);
  if (!row) {
    if (JSON.stringify(configuration) !== JSON.stringify(scoredTapConfiguration(configuration.track)))
      throw bad();
    const seed = crypto.randomUUID();
    const exercise = generateScoredTap(configuration.track, seed, avoid ?? undefined);
    await db
      .prepare(
        `INSERT INTO scored_sessions(id,user_id,exam,level,started_at,deck)
      VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`
      )
      .bind(
        body.id,
        owner,
        exam,
        configuration.track,
        Date.now(),
        JSON.stringify({ configuration, exercise, seed, avoid, countInBars: SCORED_TAP_COUNT_IN, assessmentVersion: SCORED_TAP_ASSESSMENT_VERSION })
      )
      .run();
    row = await get(db, body.id);
  }
  if (row.user_id !== owner || row.exam !== exam) throw conflict();
  const ticket = JSON.parse(row.deck);
  if (
    JSON.stringify(ticket.configuration) !== JSON.stringify(configuration) ||
    ticket.avoid !== avoid
  )
    throw conflict();
  return json({ id: row.id, exercise: ticket.exercise, countInBars: ticket.countInBars ?? SCORED_TAP_COUNT_IN });
}

async function arm(db, row, ticket, body) {
  if (
    !only(body, ["id", "exerciseId", "countInBars"]) ||
    !TAP_COUNT_IN_BARS.includes(body.countInBars) ||
    (ticket.assessmentVersion >= 1 && body.countInBars !== (ticket.countInBars ?? SCORED_TAP_COUNT_IN))
  )
    throw bad();
  if (ticket.exercise.id !== body.exerciseId) throw conflict();
  await db
    .prepare(
      `UPDATE scored_sessions SET revision=1, started_at=?, answers=?
    WHERE id=? AND revision=0 AND finalized_at IS NULL`
    )
    .bind(Date.now(), JSON.stringify({ countInBars: body.countInBars }), row.id)
    .run();
  const current = await get(db, row.id);
  if (JSON.parse(current.answers).countInBars !== body.countInBars)
    throw conflict();
  return json({ id: row.id, active: current.revision === 1 && current.finalized_at === null });
}

function compute(exercise, countInBars, captures, assessmentVersion) {
  if (!Array.isArray(captures) || captures.length !== 2) throw bad();
  const plan = createTapAttemptPlan(exercise, countInBars);
  const targets = exercise.targets;
  const midpoint =
    (plan.onsetReferences[targets.length - 1].offsetSeconds +
      plan.onsetReferences[targets.length].offsetSeconds) *
    500;
  let previousSequence = -1;
  const inputs = captures.map((round, i) => {
    if (
      !only(round, ["roundNumber", "skipped", "taps"]) ||
      round.roundNumber !== i + 1 ||
      typeof round.skipped !== "boolean" ||
      !Array.isArray(round.taps) ||
      round.taps.length > 256 ||
      (round.skipped && round.taps.length)
    )
      throw bad();
    const first = plan.onsetReferences[i * targets.length].offsetSeconds * 1000;
    const last =
      plan.onsetReferences[(i + 1) * targets.length - 1].offsetSeconds * 1000;
    const naturalStart = first - targets[0].associationMs;
    const naturalEnd = last + targets.at(-1).associationMs;
    const start = i === 0 ? naturalStart : Math.max(naturalStart, midpoint);
    const end = i === 0 ? Math.min(naturalEnd, midpoint) : naturalEnd;
    const anchor = first - targets[0].offsetMs;
    for (const tap of round.taps) {
      if (
        !only(tap, ["sequence", "offsetMs"]) ||
        !Number.isSafeInteger(tap.sequence) ||
        tap.sequence <= previousSequence ||
        !Number.isFinite(tap.offsetMs)
      )
        throw bad();
      const time = anchor + tap.offsetMs;
      if (time < start - windowSlackMs || time > end + windowSlackMs)
        throw bad();
      previousSequence = tap.sequence;
    }
    return round;
  });
  const { meter, tempo } = exercise.pattern;
  const pulseMs =
    ticksToSeconds(deriveMeter(meter).pulseTicks, meter, tempo.pulseBpm) * 1000;
  return {
    score: calculateTapTwoRoundScore(targets, inputs, pulseMs, assessmentVersion >= 1),
    durationMs: plan.durationSeconds * 1000,
  };
}

async function result(db, row) {
  const balance = await db
    .prepare(
      `SELECT COALESCE(SUM(json_extract(settlement,'$.earnedXP')),0) AS xp
    FROM scored_sessions WHERE user_id=?`
    )
    .bind(row.user_id)
    .first();
  return json({
    id: row.id,
    result: JSON.parse(row.settlement),
    cumulativeXP: balance.xp,
  });
}

async function finish(db, row, ticket, body) {
  if (
    !only(body, ["id", "exerciseId", "rounds"]) ||
    ticket.exercise.id !== body.exerciseId
  )
    throw bad();
  if (row.settlement) return result(db, row);
  if (row.revision !== 1) throw conflict();
  const { countInBars } = JSON.parse(row.answers);
  const now = Date.now();
  let verification;
  let verificationReason;
  if (body.rounds === null) {
    verificationReason = "incomplete";
  } else {
    try {
      verification = compute(ticket.exercise, countInBars, body.rounds, ticket.assessmentVersion);
    } catch (error) {
      if (!(error instanceof RequestError)) throw error;
      verificationReason = "invalid-tap";
    }
    if (
      verification &&
      now - row.started_at + networkSlackMs < verification.durationMs
    )
      verificationReason = "too-early";
    if (verification && verification.score.roundsPlayed !== 2)
      verificationReason = verification.score.roundsPlayed
        ? "incomplete"
        : "no-taps";
  }
  const accuracy = verification?.score.overallAccuracyPercent ?? null;
  if (!verificationReason && accuracy === null)
    verificationReason = "invalid-tap";
  const completed = !verificationReason;
  const score = scoreSession({
    level: row.level,
    mode: "scored",
    completed,
    verified: completed,
    rawAccuracy: accuracy,
  });
  const rounds =
    verification?.score.rounds.map(r => ({
      round: r.roundNumber,
      status: r.status,
      accuracy: r.accuracyPercent,
      missed: r.missedTargetCount,
      extra: r.extraTapCount,
    })) ?? [];
  const timing = verification?.score;
  const notes = timing?.rounds.flatMap(round => round.noteResults) ?? [];
  const summary = {
    rounds,
    roundsPlayed: timing?.roundsPlayed ?? 0,
    playedTargetCount:
      ticket.exercise.targets.length * (timing?.roundsPlayed ?? 0),
    missedTargetCount: timing?.missedTargetCount ?? 0,
    extraTapCount: timing?.extraTapCount ?? 0,
    earlyTapCount: notes.filter(note => note.matchStatus === "early").length,
    lateTapCount: notes.filter(note => note.matchStatus === "late").length,
    scoreOutOfTen: timing?.scoreOutOfTen ?? null,
  };
  const settlement = {
    ...score,
    reason: verificationReason ?? score.reason,
    completed,
    accuracy,
    summary,
    awardedAt: completed ? now : null,
  };

  const configuration = {
    ...ticket.configuration,
    ...(ticket.assessmentVersion === undefined ? {} : { assessmentVersion: ticket.assessmentVersion }),
    countInBars,
    learningMode: "scored",
    exam,
  };
  await db.batch([
    db
      .prepare(
        `UPDATE scored_sessions SET revision=2, finalized_at=?, settlement=?, answers=?
      WHERE id=? AND revision=1 AND finalized_at IS NULL`
      )
      .bind(
        now,
        JSON.stringify(settlement),
        JSON.stringify({
          countInBars,
          rounds: verification ? body.rounds : null,
        }),
        row.id
      ),
    db
      .prepare(
        `INSERT INTO practice_sessions
      (user_id,id,module,mode,level,started_at,completed_at,status,total,answered,correct,skipped,score,scoring_version,configuration,details)
      SELECT user_id,'xp-' || id,'rhythm-training','tap-graded',CAST(level AS TEXT),started_at,finalized_at,
      CASE WHEN json_extract(settlement,'$.completed')=1 THEN 'completed' ELSE 'ended-early' END,
      2,NULL,NULL,NULL,json_extract(settlement,'$.accuracy'),?,?,
      json_patch(json_extract(settlement,'$.summary'),json_object('xp',json(settlement),'exerciseId',?))
      FROM scored_sessions WHERE id=? AND finalized_at IS NOT NULL ON CONFLICT(user_id,id) DO NOTHING`
      )
      .bind(
        SCORING_VERSION,
        JSON.stringify(configuration),
        ticket.exercise.id,
        row.id
      ),
    db.prepare("DELETE FROM leaderboard_cache").bind(),
  ]);
  return result(db, await get(db, row.id));
}

export async function handleTapScored(db, owner, action, body) {
  if (!owner)
    throw new RequestError(401, "Hãy đăng nhập trước khi thi Tap Rhythm.");
  if (action === "issue") return issue(db, owner, body);
  const row = await get(db, body.id);
  if (!row || row.user_id !== owner || row.exam !== exam) throw missing();
  if (!row.settlement && Date.now() - row.started_at > expiryMs)
    throw new RequestError(410, "Phiên thi Tap Rhythm đã hết hạn.");
  const ticket = JSON.parse(row.deck);
  if (action === "arm") return arm(db, row, ticket, body);
  if (action === "finish") return finish(db, row, ticket, body);
  throw missing();
}
