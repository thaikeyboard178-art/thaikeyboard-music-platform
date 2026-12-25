import { readMastery } from "./mastery.js";
import { xpSummary, historyXP } from "./xpRead.js";
import { SCORING_VERSION } from "../shared/scoring/v1.js";
import { canClaimAdmin, provisionFirstAdmin } from "./provision.js";
// Identity headers here are supplied by the Sites dispatch boundary. Never take
// identity or role from a client payload, query string, or browser cookie.
const modules = new Set([
  "note-reading",
  "rhythm-training",
  "chord-recognition",
  "pitch-interval",
]);
const maximumBody = 768 * 1024;
const pageSize = 25;
const idPattern = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/;
const sessionFields = [
  "id",
  "module",
  "mode",
  "level",
  "startedAt",
  "completedAt",
  "status",
  "total",
  "answered",
  "correct",
  "skipped",
  "score",
  "scoringVersion",
  "configuration",
  "details",
];
const noteCurriculum = `CASE WHEN module='note-reading' THEN
  COALESCE(json_extract(configuration,'$.curriculumVersion'),
           json_extract(configuration,'$.settings.curriculumVersion'),1)
  END`;
const summaryFields = `id,module,mode,level,started_at AS startedAt,completed_at AS completedAt,
  status,total,answered,correct,skipped,score,scoring_version AS scoringVersion,${noteCurriculum} AS curriculumVersion,${historyXP()}`;
export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const badRequest = () => new RequestError(400, "Dữ liệu gửi lên không hợp lệ.");
const missing = () => new RequestError(404, "Không tìm thấy dữ liệu.");
export function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
export function identity(request) {
  const id = request.headers.get("oai-authenticated-user-id");
  const email = request.headers.get("oai-authenticated-user-email");
  if (!id || !email) return null;
  let name = request.headers.get("oai-authenticated-user-full-name") || "";
  if (
    request.headers.get("oai-authenticated-user-full-name-encoding") ===
    "percent-encoded-utf-8"
  ) {
    try {
      name = decodeURIComponent(name);
    } catch {
      name = "";
    }
  }
  return {
    id,
    email,
    name: name.trim().slice(0, 80) || email.split("@")[0].slice(0, 80),
  };
}
export function assertWriteContext(request, user) {
  if (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    (request.headers.has("origin") &&
      request.headers.get("origin") !== new URL(request.url).origin)
  )
    throw new RequestError(403, "Nguồn yêu cầu không hợp lệ.");
  if (request.headers.get("X-Member-Account") !== user.id)
    throw new RequestError(
      409,
      "Tài khoản đang đăng nhập đã thay đổi. Hãy tải lại trang."
    );
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  )
    throw new RequestError(415, "Yêu cầu phải dùng JSON.");
}
export async function readBody(request, limit = maximumBody) {
  const tooLarge = () => new RequestError(413, "Dữ liệu phiên quá lớn.");
  if (Number(request.headers.get("content-length")) > limit) throw tooLarge();
  const reader = request.body?.getReader();
  if (!reader) throw badRequest();
  const decoder = new TextDecoder();
  let size = 0,
    text = "";
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.length;
    if (size > limit) {
      await reader.cancel();
      throw tooLarge();
    }
    text += decoder.decode(chunk.value, { stream: true });
  }
  try {
    const value = JSON.parse(text + decoder.decode());
    if (!object(value)) throw badRequest();
    return value;
  } catch {
    throw badRequest();
  }
}
const object = v => v !== null && typeof v === "object" && !Array.isArray(v);
const label = (v, n) =>
  typeof v === "string" &&
  v.trim().length > 0 &&
  v.length <= n &&
  !/[\x00-\x1f\x7f]/.test(v);
const count = n => Number.isSafeInteger(n) && n >= 0;
const timestamp = n => count(n) && n > 0 && n <= 8640000000000000;
function validateSession(s) {
  if (
    Object.keys(s).length !== sessionFields.length ||
    !sessionFields.every(k => Object.hasOwn(s, k)) ||
    !label(s.id, 160) ||
    !idPattern.test(s.id) ||
    s.id.startsWith("xp-") ||
    !modules.has(s.module) ||
    !label(s.mode, 100) ||
    (s.level !== null && !label(s.level, 100)) ||
    !timestamp(s.startedAt) ||
    !timestamp(s.completedAt) ||
    s.startedAt > s.completedAt ||
    !["completed", "ended-early"].includes(s.status) ||
    !count(s.total) ||
    ![s.answered, s.skipped, s.correct].every(
      n => n === null || (count(n) && n <= s.total)
    ) ||
    (s.answered !== null && s.correct !== null && s.correct > s.answered) ||
    (s.score !== null &&
      (!Number.isFinite(s.score) ||
        s.score < 0 ||
        s.score > 100 ||
        s.answered === 0)) ||
    !label(s.scoringVersion, 120) ||
    s.scoringVersion === SCORING_VERSION ||
    s.configuration?.learningMode === "scored" ||
    !object(s.configuration) ||
    (!object(s.details) && !Array.isArray(s.details))
  )
    throw badRequest();
}
function registerStatement(db, user) {
  const now = Date.now();
  return db
    .prepare(
      `INSERT INTO member_profiles(id,display_name,email,created_at,updated_at)
    VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET email=excluded.email,updated_at=excluded.updated_at WHERE member_profiles.email IS NOT excluded.email`
    )
    .bind(user.id, user.name, user.email, now, now);
}
async function profile(db, user) {
  const [, rows] = await db.batch([
    registerStatement(db, user),
    db
      .prepare(
        "SELECT id,display_name AS name,role,created_at AS createdAt,leaderboard_opt_in AS leaderboardOptIn,leaderboard_name AS leaderboardName FROM member_profiles WHERE id=?"
      )
      .bind(user.id),
  ]);
  return { ...rows.results[0], email: user.email };
}
function fullDetail(row) {
  return {
    ...row,
    configuration: JSON.parse(row.configuration),
    details: JSON.parse(row.details),
  };
}
function detailStatement(db, owner, id) {
  return db
    .prepare(
      `SELECT ${summaryFields},configuration,details FROM practice_sessions WHERE user_id=? AND id=?`
    )
    .bind(owner, id);
}
async function record(db, user, s) {
  validateSession(s);
  if (s.module === "rhythm-training") {
    const { rhythmLevelOrder, ...configuration } = s.configuration;
    if (rhythmLevelOrder !== 2 && (s.level === "5" || s.level === "6")) {
      // Practice saves queued by the previous client still use the old numbering.
      const oldLevel = Number(s.level);
      const level = 11 - oldLevel;
      if (configuration.track === oldLevel) configuration.track = level;
      s = { ...s, level: String(level), configuration };
    } else {
      s = { ...s, configuration };
    }
  }
  if (s.module === "pitch-interval" && s.mode === "visual" &&
      Number.isInteger(s.configuration.level) && s.configuration.level === Number(s.level) + 1) {
    // The previous client numbered Visual one below the Level it stored in its
    // settings; saves it still has queued take the number used now.
    s = { ...s, level: String(s.configuration.level) };
  }
  if (s.module === "rhythm-training" && (
    s.level === "bonus" || s.configuration.track === "bonus" ||
    (s.configuration.meter?.numerator === 2 && s.configuration.meter?.denominator === 2)
  )) {
    // An old client retry may still read an already saved session.
    const existing = await detailStatement(db, user.id, s.id).first();
    if (existing) {
      const saved = fullDetail(existing);
      if (sessionFields.every(key => JSON.stringify(saved[key]) === JSON.stringify(s[key])))
        return json({ id: s.id, saved: true });
      throw new RequestError(409, "Mã phiên đã được dùng cho kết quả khác.");
    }
    throw new RequestError(400, "Bonus 2/2 đã ngừng hỗ trợ.");
  }
  const insert = db
    .prepare(
      `INSERT INTO practice_sessions(user_id,id,module,mode,level,started_at,completed_at,status,total,
    answered,correct,skipped,score,scoring_version,configuration,details) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(user_id,id) DO NOTHING`
    )
    .bind(
      user.id,
      s.id,
      s.module,
      s.mode,
      s.level,
      s.startedAt,
      s.completedAt,
      s.status,
      s.total,
      s.answered,
      s.correct,
      s.skipped,
      s.score,
      s.scoringVersion,
      JSON.stringify(s.configuration),
      JSON.stringify(s.details)
    );
  const [, saved, read] = await db.batch([
    registerStatement(db, user),
    insert,
    detailStatement(db, user.id, s.id),
  ]);
  if (!saved.meta.changes) {
    const existing = fullDetail(read.results[0]);
    if (
      sessionFields.some(
        k => JSON.stringify(existing[k]) !== JSON.stringify(s[k])
      )
    )
      throw new RequestError(409, "Mã phiên đã được dùng cho kết quả khác.");
  }
  return json({ id: s.id, saved: true }, saved.meta.changes ? 201 : 200);
}
function historyFilters(params) {
  const clauses = [],
    args = [];
  for (const [field, operator] of [
    ["module", "="],
    ["level", "="],
    ["from", ">="],
    ["to", "<="],
  ]) {
    const v = params.get(field);
    if (!v) continue;
    if ((field === "module" && !modules.has(v)) || !label(v, 100))
      throw badRequest();
    const isDate = field === "from" || field === "to";
    if (isDate && !count(Number(v))) throw badRequest();
    clauses.push(`${isDate ? "completed_at" : field} ${operator} ?`);
    args.push(isDate ? Number(v) : v);
  }
  const cursor = params.get("cursor");
  if (cursor) {
    const i = cursor.indexOf("~"),
      time = Number(cursor.slice(0, i)),
      id = cursor.slice(i + 1);
    if (i < 1 || !timestamp(time) || !idPattern.test(id)) throw badRequest();
    clauses.push("(completed_at,id) < (?,?)");
    args.push(time, id);
  }
  return { clauses, args };
}
async function history(db, owner, params) {
  const { clauses, args } = historyFilters(params);
  const where = ["user_id=?", ...clauses].join(" AND ");
  const { results } = await db
    .prepare(
      `SELECT ${summaryFields} FROM practice_sessions WHERE ${where}
    ORDER BY completed_at DESC,id DESC LIMIT ?`
    )
    .bind(owner, ...args, pageSize + 1)
    .all();
  const items = results.slice(0, pageSize);
  const last = items.at(-1);
  return json({
    items,
    nextCursor:
      results.length > pageSize ? last.completedAt + "~" + last.id : null,
  });
}
async function progress(db, owner) {
  const [overview, groups] = await db.batch([
    db
      .prepare(
        `SELECT COUNT(*) AS totalSessions,COALESCE(SUM(answered),0) AS totalAnswered,
      COUNT(DISTINCT date(completed_at/1000,'unixepoch','+7 hours')) AS activeDays,MAX(completed_at) AS lastAt
      FROM practice_sessions WHERE user_id=?`
      )
      .bind(owner),
    db
      .prepare(
        `WITH ranked AS (
      SELECT module,mode,level,scoring_version AS scoringVersion,completed_at AS lastAt,score AS latestScore,
      configuration,${noteCurriculum} AS curriculumVersion, COUNT(*) OVER skill AS count,MAX(score) OVER skill AS bestScore,
      ROW_NUMBER() OVER (PARTITION BY module,mode,level,scoring_version,${noteCurriculum} ORDER BY completed_at DESC,id DESC) AS rn
      FROM practice_sessions WHERE user_id=?
      WINDOW skill AS (PARTITION BY module,mode,level,scoring_version,${noteCurriculum}))
      SELECT module,mode,level,scoringVersion,lastAt,latestScore,count,bestScore,configuration,curriculumVersion
      FROM ranked WHERE rn=1 ORDER BY lastAt DESC`
      )
      .bind(owner),
  ]);
  return json({
    ...overview.results[0],
    xp: await xpSummary(db, owner),
    groups: groups.results.map(({ configuration, ...group }) => ({
      ...group,
      latestConfiguration: JSON.parse(configuration),
    })),
  });
}
export async function handleMember(request, env) {
  try {
    const user = identity(request);
    const { pathname, searchParams } = new URL(request.url);
    const root = pathname === "/api/member";
    if (!user) {
      if (root && request.method === "GET") return json({ user: null });
      throw new RequestError(
        401,
        "Phiên đăng nhập đã hết hoặc bạn chưa đăng nhập."
      );
    }
    if (!["GET", "PATCH", "POST"].includes(request.method))
      throw new RequestError(405, "Phương thức không được hỗ trợ.");
    if (request.method !== "GET") assertWriteContext(request, user);
    const db = env.DB;
    if (root && request.method === "GET") {
      const current = await profile(db, user);
      return json({
        user: { ...current, canClaimAdmin: await canClaimAdmin(env, user) },
      });
    }
    if (pathname === "/api/member/claim-admin" && request.method === "POST") {
      if (env.ADMIN_BOOTSTRAP_USER_ID !== user.id)
        throw new RequestError(
          403,
          "Chủ sở hữu chưa cấp quyền khởi tạo cho tài khoản này."
        );
      const body = await readBody(request, 1024);
      const confirmed =
        Object.keys(body).length === 1 && body.confirmed === true;
      if (!(await provisionFirstAdmin(db, user.id, confirmed)))
        throw new RequestError(
          409,
          "Không thể khởi tạo quyền Admin. Hãy tải lại hồ sơ."
        );
      return json({ updated: true });
    }
    if (root && request.method === "PATCH") {
      const body = await readBody(request);
      if (Object.keys(body).length !== 1 || !label(body.name, 80))
        throw badRequest();
      await db.batch([
        registerStatement(db, user),
        db
          .prepare(
            "UPDATE member_profiles SET display_name=?,updated_at=? WHERE id=?"
          )
          .bind(body.name.trim(), Date.now(), user.id),
      ]);
      return json({ user: await profile(db, user) });
    }
    if (pathname === "/api/member/leaderboard" && request.method === "PATCH") {
      const body = await readBody(request, 1024);
      if (
        Object.keys(body).length !== 2 ||
        typeof body.optIn !== "boolean" ||
        (body.optIn &&
          (!label(body.publicName, 60) ||
            /@/.test(body.publicName) ||
            /(?:\d[\s().+-]*){8,}/.test(body.publicName))) ||
        (!body.optIn && body.publicName !== null && body.publicName !== "")
      )
        throw badRequest();
      await db.batch([
        registerStatement(db, user),
        db.prepare(
          "UPDATE member_profiles SET leaderboard_opt_in=?,leaderboard_name=?,updated_at=? WHERE id=?"
        ).bind(body.optIn ? 1 : 0, body.optIn ? body.publicName.trim() : null, Date.now(), user.id),
        db.prepare("DELETE FROM leaderboard_cache").bind(),
      ]);
      return json({ user: await profile(db, user) });
    }
    if (pathname === "/api/member/sessions") {
      if (request.method === "POST")
        return await record(db, user, await readBody(request));
      if (request.method === "GET")
        return await history(db, user.id, searchParams);
    }
    if (request.method === "GET" && pathname === "/api/member/mastery")
      return json(await readMastery(db, user.id));
    if (request.method === "GET" && pathname === "/api/member/progress")
      return await progress(db, user.id);
    if (
      request.method === "GET" &&
      pathname.startsWith("/api/member/sessions/")
    ) {
      const id = decodeURIComponent(
        pathname.slice("/api/member/sessions/".length)
      );
      if (!idPattern.test(id)) throw missing();
      const row = await detailStatement(db, user.id, id).first();
      if (!row) throw missing();
      return json({ session: fullDetail(row) });
    }
    throw missing();
  } catch (error) {
    if (error instanceof RequestError)
      return json({ error: error.message }, error.status);
    return json(
      { error: "Chưa thể truy cập dữ liệu học tập. Vui lòng thử lại." },
      503
    );
  }
}
