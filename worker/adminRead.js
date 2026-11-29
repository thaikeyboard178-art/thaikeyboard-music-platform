import { readMastery } from "./mastery.js";
import { historyXP, xpSummary } from "./xpRead.js";
import { RequestError } from "./member.js";
// All entry points are invoked after server-side administrator authorization.
const moduleIds = [
  "note-reading",
  "rhythm-training",
  "chord-recognition",
  "pitch-interval",
];
const pageSize = 25;
const dayMs = 86_400_000;
const vnOffset = 7 * 3_600_000;
const localDate = column => `date(${column}/1000,'unixepoch','+7 hours')`;
const countCompleted =
  "COUNT(*) FILTER (WHERE status='completed') AS completed";
const countEarly = "COUNT(*) FILTER (WHERE status='ended-early') AS endedEarly";
const moduleTotals = `COUNT(*) AS sessions,COUNT(DISTINCT user_id) AS users,${countCompleted},${countEarly}`;

function reject(status, message) {
  throw new RequestError(status, message);
}
function value(params, key, max = 160) {
  const s = params.get(key)?.trim() || "";
  if (s.length > max || /[\u0000-\u001f\u007f]/.test(s))
    reject(400, "Giá trị bộ lọc không hợp lệ.");
  return s;
}
function choice(params, key, allowed, required = false) {
  const s = value(params, key);
  if ((s || required) && !allowed.includes(s))
    reject(400, "Lựa chọn bộ lọc không hợp lệ.");
  return s;
}
function dayStart(input) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) reject(400, "Ngày không hợp lệ.");
  const time = Date.parse(input + "T00:00:00Z");
  if (
    !Number.isFinite(time) ||
    new Date(time).toISOString().slice(0, 10) !== input
  )
    reject(400, "Ngày không hợp lệ.");
  return time - vnOffset;
}
function dateFilters(params, column, where, args) {
  const from = value(params, "from"),
    to = value(params, "to");
  if (from && to && from > to) reject(400, "Khoảng ngày không hợp lệ.");
  if (from) {
    where.push(column + " >= ?");
    args.push(dayStart(from));
  }
  if (to) {
    where.push(column + " < ?");
    args.push(dayStart(to) + dayMs);
  }
}
function pageNumber(params) {
  const s = value(params, "page") || "1";
  const n = Number(s);
  if (!/^\d+$/.test(s) || !Number.isSafeInteger(n) || n < 1 || n > 10_000_000)
    reject(400, "Trang không hợp lệ.");
  return n;
}
const clause = conditions =>
  conditions.length ? " WHERE " + conditions.join(" AND ") : "";
const one = (db, sql, ...args) =>
  db
    .prepare(sql)
    .bind(...args)
    .first();
const rows = async (db, sql, ...args) =>
  (
    await db
      .prepare(sql)
      .bind(...args)
      .all()
  ).results;
async function paged(db, sql, args, params) {
  const page = pageNumber(params);
  const items = await rows(
    db,
    sql + " LIMIT ? OFFSET ?",
    ...args,
    pageSize + 1,
    (page - 1) * pageSize
  );
  return {
    items: items.slice(0, pageSize),
    page,
    hasMore: items.length > pageSize,
  };
}
function calendar(now) {
  const today = Math.floor((now + vnOffset) / dayMs) * dayMs - vnOffset;
  return { start7: today - 6 * dayMs, start30: today - 29 * dayMs, now };
}
async function series(db, { start30, now }, module) {
  const sessionDays = await rows(
    db,
    `SELECT ${localDate("completed_at")} AS day,COUNT(*) AS n
    FROM practice_sessions WHERE completed_at BETWEEN ? AND ? ${module ? "AND module=?" : ""} GROUP BY day`,
    start30,
    now,
    ...(module ? [module] : [])
  );
  const memberDays = module
    ? []
    : await rows(
        db,
        `SELECT ${localDate("created_at")} AS day,COUNT(*) AS n
    FROM member_profiles WHERE created_at BETWEEN ? AND ? GROUP BY day`,
        start30,
        now
      );
  const sessionMap = new Map(sessionDays.map(r => [r.day, r.n]));
  const memberMap = new Map(memberDays.map(r => [r.day, r.n]));
  return Array.from({ length: 30 }, (_, i) => {
    const day = new Date(start30 + i * dayMs + vnOffset)
      .toISOString()
      .slice(0, 10);
    return {
      day,
      sessions: sessionMap.get(day) ?? 0,
      ...(module ? {} : { members: memberMap.get(day) ?? 0 }),
    };
  });
}
async function overview(db, calendarRange) {
  const { start7, start30, now } = calendarRange;
  const windows = [start7, now, start30, now];
  const [members, active, sessions, found, trend] = await Promise.all([
    one(
      db,
      `SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE created_at BETWEEN ? AND ?) AS new7,
      COUNT(*) FILTER (WHERE created_at BETWEEN ? AND ?) AS new30 FROM member_profiles`,
      ...windows
    ),
    one(
      db,
      `SELECT COUNT(DISTINCT user_id) FILTER (WHERE completed_at BETWEEN ? AND ?) AS active7,
      COUNT(DISTINCT user_id) FILTER (WHERE completed_at BETWEEN ? AND ?) AS active30 FROM practice_sessions`,
      ...windows
    ),
    one(
      db,
      `SELECT COUNT(*) AS total,COUNT(*) FILTER (WHERE completed_at BETWEEN ? AND ?) AS last7,
      COUNT(*) FILTER (WHERE completed_at BETWEEN ? AND ?) AS last30,${countCompleted},${countEarly} FROM practice_sessions`,
      ...windows
    ),
    rows(
      db,
      `SELECT module,${moduleTotals} FROM practice_sessions GROUP BY module`
    ),
    series(db, calendarRange),
  ]);
  return {
    members: { ...members, ...active },
    sessions,
    trend,
    xp: await xpSummary(db),
    modules: moduleIds.map(
      module =>
        found.find(row => row.module === module) || {
          module,
          sessions: 0,
          users: 0,
          completed: 0,
          endedEarly: 0,
        }
    ),
  };
}
async function moduleStats(db, params, range) {
  const module = choice(params, "module", moduleIds, true);
  const [summary, levels, modes, trend] = await Promise.all([
    one(
      db,
      `SELECT ${moduleTotals} FROM practice_sessions WHERE module=?`,
      module
    ),
    rows(
      db,
      "SELECT level,COUNT(*) AS count FROM practice_sessions WHERE module=? GROUP BY level ORDER BY count DESC,level LIMIT 100",
      module
    ),
    rows(
      db,
      "SELECT mode,COUNT(*) AS count FROM practice_sessions WHERE module=? GROUP BY mode ORDER BY count DESC,mode LIMIT 100",
      module
    ),
    series(db, range, module),
  ]);
  return { module, ...summary, levels, modes, trend };
}
const profileFields =
  "p.id,p.display_name AS name,p.email,p.role,p.created_at AS createdAt";
const memberStatsFields = `,(SELECT MAX(completed_at) FROM practice_sessions WHERE user_id=p.id) AS lastAt,
    (SELECT COUNT(*) FROM practice_sessions WHERE user_id=p.id) AS sessions`;
async function members(db, params, range) {
  const where = [],
    args = [];
  const q = value(params, "q");
  if (q) {
    where.push(
      "(instr(lower(p.display_name),lower(?))>0 OR instr(lower(p.email),lower(?))>0)"
    );
    args.push(q, q);
  }
  const role = choice(params, "role", ["student", "teacher", "admin"]);
  if (role) {
    where.push("p.role=?");
    args.push(role);
  }
  dateFilters(params, "p.created_at", where, args);
  const activeDays = choice(params, "activeDays", ["7", "30"]);
  if (activeDays) {
    where.push(
      "EXISTS(SELECT 1 FROM practice_sessions WHERE user_id=p.id AND completed_at BETWEEN ? AND ?)"
    );
    args.push(activeDays === "7" ? range.start7 : range.start30, range.now);
  }
  return paged(
    db,
    `SELECT ${profileFields}${memberStatsFields} FROM member_profiles p${clause(where)} ORDER BY p.created_at DESC,p.id`,
    args,
    params
  );
}
async function memberDetail(db, params) {
  const id = value(params, "id");
  const member = await one(
    db,
    `SELECT ${profileFields}${memberStatsFields},
    (SELECT COUNT(DISTINCT ${localDate("completed_at")}) FROM practice_sessions WHERE user_id=p.id) AS activeDays
    FROM member_profiles p WHERE p.id=?`,
    id
  );
  if (!member) reject(404, "Không tìm thấy thành viên.");
  const groups = await rows(
    db,
    `WITH recent AS (SELECT module,mode,level,scoring_version AS scoringVersion,
    completed_at AS lastAt,score AS latestScore,COUNT(*) OVER skill AS count,MAX(score) OVER skill AS bestScore,
    ROW_NUMBER() OVER (PARTITION BY module,mode,level,scoring_version ORDER BY completed_at DESC,id DESC) AS rn
    FROM practice_sessions WHERE user_id=? WINDOW skill AS (PARTITION BY module,mode,level,scoring_version))
    SELECT module,mode,level,scoringVersion,lastAt,latestScore,count,bestScore FROM recent WHERE rn=1 ORDER BY lastAt DESC LIMIT 500`,
    id
  );
  return { member, groups, xp: await xpSummary(db, id), mastery: await readMastery(db, id) };
}
const sessionFields = `s.id,s.user_id AS userId,p.display_name AS name,s.module,s.mode,s.level,s.status,s.score,
  s.started_at AS startedAt,s.completed_at AS completedAt,${historyXP("s.")}`;
const sessionSource =
  " FROM practice_sessions s JOIN member_profiles p ON p.id=s.user_id";
async function sessions(db, params) {
  const where = [],
    args = [];
  const conditions = [
    ["s.user_id", value(params, "member")],
    ["s.module", choice(params, "module", moduleIds)],
    ["s.mode", value(params, "mode")],
    ["s.level", value(params, "level")],
    ["s.status", choice(params, "status", ["completed", "ended-early"])],
  ];
  for (const [column, v] of conditions)
    if (v) {
      where.push(column + "=?");
      args.push(v);
    }
  dateFilters(params, "s.completed_at", where, args);
  return paged(
    db,
    "SELECT " +
      sessionFields +
      sessionSource +
      clause(where) +
      " ORDER BY s.completed_at DESC,s.user_id,s.id",
    args,
    params
  );
}
async function sessionDetail(db, params) {
  const row = await one(
    db,
    "SELECT " +
      sessionFields +
      ",s.total,s.answered,s.correct,s.skipped,s.scoring_version AS scoringVersion,s.configuration,s.details" +
      sessionSource +
      " WHERE s.user_id=? AND s.id=?",
    value(params, "member"),
    value(params, "id")
  );
  if (!row) reject(404, "Không tìm thấy phiên luyện.");
  return {
    session: {
      ...row,
      configuration: JSON.parse(row.configuration),
      details: JSON.parse(row.details),
    },
  };
}
export async function readAdmin(db, section, params) {
  const range = calendar(Date.now());
  switch (section) {
    case "overview":
      return overview(db, range);
    case "modules":
      return moduleStats(db, params, range);
    case "members":
      return members(db, params, range);
    case "member":
      return memberDetail(db, params);
    case "sessions":
      return sessions(db, params);
    case "session":
      return sessionDetail(db, params);
    case "audit":
      return paged(
        db,
        `SELECT id,actor,action,target,occurred_at AS occurredAt,outcome,
      before_role AS beforeRole,after_role AS afterRole FROM admin_audit ORDER BY occurred_at DESC,id DESC`,
        [],
        params
      );
    case "system": {
      const counts = await one(
        db,
        `SELECT (SELECT COUNT(*) FROM member_profiles) AS members,
        (SELECT COUNT(*) FROM practice_sessions) AS sessions,(SELECT MAX(t) FROM
        (SELECT MAX(updated_at) AS t FROM member_profiles UNION ALL SELECT MAX(completed_at) FROM practice_sessions
        UNION ALL SELECT MAX(occurred_at) FROM admin_audit)) AS lastAt`
      );
      return { ...counts, checkedAt: range.now, db: "ok" };
    }
    default:
      reject(404, "Không tìm thấy mục quản trị.");
  }
}
