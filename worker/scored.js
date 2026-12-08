import { NOTE_CURRICULUM_VERSION } from "../client/src/modules/note-reading/curriculum.ts";
import { noteAtDiatonicPosition } from "../client/src/modules/note-reading/notation/musicTheory.ts";
import { handleTapScored } from "./tapScored.js";
import { xpSummary } from "./xpRead.js";
import {
  assertWriteContext,
  identity,
  json,
  readBody,
  RequestError,
} from "./member.js";
import {
  exams,
  EXAM_LENGTH,
  scoreSession,
  SCORING_VERSION,
} from "../shared/scoring/v1.js";
import {
  defaultExamConfiguration,
  examDeck,
  publicQuestion,
  validateExamConfiguration,
  standardExamConfiguration,
  ASSESSMENT_VERSION,
} from "./examDeck.js";

const uuid = /^[\da-f-]{36}$/i;
const invalid = () => new RequestError(400, "Dữ liệu bài thi không hợp lệ.");
const conflict = () =>
  new RequestError(409, "Phiên đã chuyển câu. Hãy thử lại.");
const expired = () => new RequestError(410, "Phiên thi đã hết hạn.");

async function load(db, owner, id) {
  const row = await db
    .prepare("SELECT * FROM scored_sessions WHERE id=? AND user_id IS ?")
    .bind(id, owner)
    .first();
  if (!row) throw new RequestError(404, "Không tìm thấy phiên thi.");
  return row;
}

function usesQuestionFeedback(row, configuration) {
  return (
    row.exam !== "tap-rhythm" &&
    typeof configuration?.autoAdvance === "boolean"
  );
}

function questionDeadline(row, configuration, answers) {
  if (
    !row.configuration ||
    configuration?.speedLimitSeconds == null ||
    (configuration.curriculumVersion !== NOTE_CURRICULUM_VERSION && configuration.exerciseMode !== "speed")
  )
    return null;
  const start =
    row.revision === 0 ? row.started_at : answers.at(-1)?.nextStartedAt;
  return start == null ? null : start + configuration.speedLimitSeconds * 1000;
}

async function show(db, row) {
  const questions = JSON.parse(row.deck);
  const configuration = row.configuration
    ? JSON.parse(row.configuration)
    : defaultExamConfiguration(row.exam, row.level);
  const answers = JSON.parse(row.answers);
  const hasFeedback =
    row.configuration &&
    usesQuestionFeedback(row, JSON.parse(row.configuration));
  const feedback = hasFeedback && answers.length ? answers.at(-1) : null;
  if (!row.settlement)
    return json({
      id: row.id,
      exam: row.exam,
      level: row.level,
      configuration,
      revision: row.revision,
      question:
        feedback && feedback.nextStartedAt == null
          ? undefined
          : publicQuestion(questions[row.revision], configuration.assessmentVersion >= 2),
      feedback:
        feedback && feedback.nextStartedAt == null ? feedback : undefined,
      remainingMs: (() => {
        const deadline = questionDeadline(row, configuration, answers);
        return deadline == null ? null : Math.max(0, deadline - Date.now());
      })(),
      total: EXAM_LENGTH,
    });
  const result = JSON.parse(row.settlement);
  const total = row.user_id
    ? await db
        .prepare(
          `SELECT COALESCE(SUM(json_extract(settlement,'$.earnedXP')),0) AS xp
    FROM scored_sessions WHERE user_id=?`
        )
        .bind(row.user_id)
        .first()
    : null;
  return json({
    id: row.id,
    exam: row.exam,
    level: row.level,
    configuration,
    result,
    cumulativeXP: total?.xp ?? null,
  });
}

function settle(row, answers, now) {
  const completed = answers.length === EXAM_LENGTH;
  const correct = answers.filter(a => a.status === "correct").length;
  const skipped = answers.filter(a => a.status === "skipped").length;
  const answered = answers.length - skipped;
  const score = scoreSession({
    level: row.level,
    mode: "scored",
    completed,
    verified: !!row.user_id,
    total: EXAM_LENGTH,
    correct,
    skipped,
  });
  return {
    ...score,
    reason: completed && !row.user_id ? "guest" : score.reason,
    completed,
    correct,
    skipped,
    incorrect: answered - correct,
    answered,
    accuracy: answered ? (correct / answered) * 100 : null,
    answers,
    total: EXAM_LENGTH,
    awardedAt: score.reason === "eligible" ? now : null,
  };
}

async function update(db, row, body) {
  if (row.exam === "tap-rhythm") throw invalid();
  if (row.settlement) return show(db, row);
  if (Date.now() - row.started_at > 24 * 60 * 60 * 1000) throw expired();
  if (!Number.isInteger(body.revision)) throw invalid();
  if (body.revision < row.revision) return show(db, row);
  if (body.revision !== row.revision) throw conflict();

  const storedConfiguration = row.configuration
    ? JSON.parse(row.configuration)
    : defaultExamConfiguration(row.exam, row.level);
  const answers = JSON.parse(row.answers);
  const hasFeedback =
    row.configuration &&
    usesQuestionFeedback(row, JSON.parse(row.configuration));
  const waiting =
    hasFeedback && answers.length > 0 && answers.at(-1).nextStartedAt == null;
  if (body.action === "next") {
    if (!waiting) return show(db, row);
    answers.at(-1).nextStartedAt = Date.now();
    await db
      .prepare(
        "UPDATE scored_sessions SET answers=? WHERE id=? AND revision=? AND answers=? AND finalized_at IS NULL"
      )
      .bind(JSON.stringify(answers), row.id, row.revision, row.answers)
      .run();
    return show(db, await load(db, row.user_id, row.id));
  }
  if (body.action === "answer" || body.action === "timeout") {
    if (waiting) throw conflict();
    const deadline = questionDeadline(row, storedConfiguration, answers);
    const timedOut = deadline != null && Date.now() >= deadline;
    if (body.action === "timeout" && !timedOut) return show(db, row);
    const questions = JSON.parse(row.deck);
    const q = questions[row.revision];
    const selected = Number.isInteger(body.choice)
      ? q.choices[body.choice]
      : null;
    const pianoAnswer =
      row.exam === "note-reading" &&
      storedConfiguration.answerMethod === "piano" &&
      !timedOut &&
      body.choice !== null;
    const expectedPitch = pianoAnswer
      ? noteAtDiatonicPosition(q.note.clef, q.note.position).pitchValue
      : null;
    if (
      pianoAnswer &&
      (!Number.isInteger(body.pitch) || body.pitch < 0 || body.pitch > 127)
    )
      throw invalid();
    if (!pianoAnswer && !timedOut && body.choice !== null && !selected)
      throw invalid();
    answers.push({
      prompt: q.prompt,
      answer: q.choices.find(c => c.id === q.correct)?.label,
      choice: timedOut
        ? "Hết giờ"
        : pianoAnswer
          ? `MIDI ${body.pitch}`
          : (selected?.label ?? null),
      status: timedOut
        ? "incorrect"
        : pianoAnswer
          ? (storedConfiguration.assessmentVersion >= 2 ? body.pitch % 12 === expectedPitch % 12 : body.pitch === expectedPitch)
            ? "correct"
            : "incorrect"
          : !selected
            ? "skipped"
            : selected.id === q.correct
              ? "correct"
              : "incorrect",
      explanation: q.explanation,
    });
  } else if (body.action !== "finish") throw invalid();

  const now = Date.now();
  const final = body.action === "finish" || answers.length === EXAM_LENGTH;
  const settlement = final ? settle(row, answers, now) : null;
  const statements = [
    db
      .prepare(
        `UPDATE scored_sessions
    SET answers=?, revision=?, finalized_at=?, settlement=?
    WHERE id=? AND revision=? AND finalized_at IS NULL`
      )
      .bind(
        JSON.stringify(answers),
        answers.length,
        final ? now : null,
        settlement ? JSON.stringify(settlement) : null,
        row.id,
        row.revision
      ),
  ];
  if (settlement)
    statements.push(db.prepare("DELETE FROM leaderboard_cache").bind());
  if (settlement && row.user_id) {
    const exam = exams[row.exam];
    // Copy only the persisted winning settlement. Concurrent finalization and
    // retry use the same primary key and cannot award a second time.
    statements.push(
      db
        .prepare(
          `INSERT INTO practice_sessions
      (user_id,id,module,mode,level,started_at,completed_at,status,total,answered,correct,skipped,score,scoring_version,configuration,details)
      SELECT user_id,'xp-' || id,?,?,CAST(level AS TEXT),started_at,finalized_at,
        CASE WHEN json_extract(settlement,'$.completed')=1 THEN 'completed' ELSE 'ended-early' END, ?,
        json_extract(settlement,'$.answered'),json_extract(settlement,'$.correct'),json_extract(settlement,'$.skipped'),
        json_extract(settlement,'$.accuracy'),?, ?, json_object('xp',json(settlement))
      FROM scored_sessions WHERE id=? AND finalized_at IS NOT NULL ON CONFLICT(user_id,id) DO NOTHING`
        )
        .bind(
          exam.module,
          exam.mode,
          EXAM_LENGTH,
          SCORING_VERSION,
          JSON.stringify({
            learningMode: "scored",
            exam: row.exam,
            settings: storedConfiguration,
          }),
          row.id
        )
    );
  }
  await db.batch(statements);
  return show(db, await load(db, row.user_id, row.id));
}

export async function handleScored(request, env) {
  try {
    const user = identity(request);
    const owner = user?.id ?? null;
    const { pathname } = new URL(request.url);
    if (request.method === "GET" && pathname === "/api/scored/summary") {
      if (!owner) throw new RequestError(401, "Hãy đăng nhập để xem XP.");
      return json(await xpSummary(env.DB, owner));
    }
    if (request.method !== "POST")
      throw new RequestError(405, "Thao tác không được hỗ trợ.");
    assertWriteContext(request, user ?? { id: "guest" });
    const tapAction = pathname.startsWith("/api/scored/tap/")
      ? pathname.split("/").at(-1)
      : null;
    const body = await readBody(request, tapAction ? 65536 : 2048);
    if (typeof body.id !== "string" || !uuid.test(body.id)) throw invalid();
    if (tapAction) return await handleTapScored(env.DB, owner, tapAction, body);
    if (pathname === "/api/scored/start") {
      if (
        !Object.hasOwn(exams, body.exam) ||
        body.exam === "tap-rhythm" ||
        !Number.isInteger(body.level) ||
        body.level < 1 ||
        body.level > exams[body.exam].levels
      )
        throw invalid();
      const previous = await env.DB.prepare(
        "SELECT * FROM scored_sessions WHERE id=?"
      ).bind(body.id).first();
      if (previous && (previous.user_id !== owner || previous.exam !== body.exam ||
        previous.level !== body.level)) throw conflict();
      const issued = previous?.configuration ? JSON.parse(previous.configuration) : undefined;
      let configuration;
      try {
        if (previous && issued?.assessmentVersion >= 1 && issued.assessmentVersion !== ASSESSMENT_VERSION) return show(env.DB, previous);
        if (previous && issued?.assessmentVersion !== ASSESSMENT_VERSION) {
          if (body.configuration !== undefined) {
            const requested = validateExamConfiguration(body.exam, body.level, body.configuration);
            const saved = validateExamConfiguration(body.exam, body.level, issued);
            if (JSON.stringify(requested) !== JSON.stringify(saved)) throw conflict();
          }
          return show(env.DB, previous);
        }
        configuration = standardExamConfiguration(body.exam, body.level, body.configuration);
      } catch (error) {
        if (error instanceof RequestError) throw error;
        throw invalid();
      }
      if (previous) {
        if (JSON.stringify(issued) !== JSON.stringify(configuration)) throw conflict();
        return show(env.DB, previous);
      }
      const rotate = body.exam === "pitch-ear" && body.level === 1;
      const questions = examDeck(body.exam, body.level, configuration, rotate ? 0 : undefined);
      if (
        questions.length !== EXAM_LENGTH ||
        questions.some(
          q => q.choices.filter(c => c.id === q.correct).length !== 1
        )
      )
        throw new RequestError(503, "Chưa thể tạo đủ câu thi hợp lệ.");
      // Select the next 4-question category inside the insert transaction.
      // Concurrent starts and retries therefore follow the same issued-session sequence.
      const selector = rotate
        ? "(SELECT CASE COUNT(*) % 3 WHEN 0 THEN ? WHEN 1 THEN ? ELSE ? END FROM scored_sessions WHERE user_id IS ? AND exam='pitch-ear' AND level=1 AND json_extract(configuration,'$.assessmentVersion')=2)"
        : "?";
      const deckArgs = [JSON.stringify(questions)];
      if (rotate) {
        for (const extra of [1,2]) deckArgs.push(JSON.stringify(examDeck(body.exam,body.level,configuration,extra)));
        deckArgs.push(owner);
      }
      await env.DB.prepare(`INSERT INTO scored_sessions(id,user_id,exam,level,started_at,deck,configuration)
        VALUES(?,?,?,?,?,${selector},?) ON CONFLICT(id) DO NOTHING`)
        .bind(body.id,owner,body.exam,body.level,Date.now(),...deckArgs,JSON.stringify(configuration)).run();
      const current = await load(env.DB, owner, body.id);
      if (
        current.exam !== body.exam ||
        current.level !== body.level ||
        JSON.stringify(
          current.configuration
            ? JSON.parse(current.configuration)
            : defaultExamConfiguration(body.exam, body.level)
        ) !== JSON.stringify(configuration)
      )
        throw conflict();
      return show(env.DB, current);
    }
    if(pathname === "/api/scored/resume"){
      const row=await load(env.DB,owner,body.id);
      if(row.exam==="tap-rhythm")throw invalid();
      if(!row.settlement && Date.now()-row.started_at>86400000)throw expired();
      return show(env.DB,row);
    }
    if (pathname === "/api/scored/listen") {
      if (!uuid.test(body.requestId) || !Number.isSafeInteger(body.revision)) throw invalid();
      // Compare and swap the existing JSON deck. Concurrent grants cannot overwrite one another.
      for (let attempt=0; attempt<3; attempt++) {
        const row=await load(env.DB,owner,body.id);
        if (!["pitch-ear","chord-ear"].includes(row.exam) || !(JSON.parse(row.configuration)?.assessmentVersion >= 2) ||
            row.settlement || row.revision!==body.revision || Date.now()-row.started_at>86400000) throw conflict();
        const feedback=JSON.parse(row.answers).at(-1);
        if (feedback && feedback.nextStartedAt==null) throw conflict();
        const deck=JSON.parse(row.deck), q=deck[row.revision];
        const grants=q.grants ?? [];
        if (grants.includes(body.requestId)) return json({audio:q.audio,plays:grants.length});
        if (grants.length>=2) throw new RequestError(409,"Đã hết lượt nghe.");
        q.grants=[...grants,body.requestId];
        const updated=await env.DB.prepare("UPDATE scored_sessions SET deck=? WHERE id=? AND revision=? AND deck=? AND finalized_at IS NULL")
          .bind(JSON.stringify(deck),row.id,row.revision,row.deck).run();
        if (updated.meta.changes===1) return json({audio:q.audio,plays:q.grants.length});
      }
      throw conflict();
    }
    if (pathname === "/api/scored/submit")
      return await update(env.DB, await load(env.DB, owner, body.id), body);
    throw new RequestError(404, "Không tìm thấy yêu cầu.");
  } catch (error) {
    return error instanceof RequestError
      ? json({ error: error.message }, error.status)
      : json({ error: "Chưa thể lưu bài thi. Hãy thử lại." }, 503);
  }
}
