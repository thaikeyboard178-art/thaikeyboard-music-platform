import { exams, SCORING_VERSION } from "../shared/scoring/v1.js";
import { evaluateLevel } from "./mastery.js";

const CACHE_KEY = "public-v1";
const CACHE_TTL = 60_000;
const moduleExams = {
  note: ["note-reading"],
  rhythm: ["tap-rhythm", "rhythm-quiz"],
  chord: ["chord-visual", "chord-ear"],
  pitch: ["pitch-visual", "pitch-ear"],
};
const moduleLabels = {
  note: "Note Reading",
  rhythm: "Rhythm Training",
  chord: "Chord Recognition",
  pitch: "Pitch & Interval",
};
const round = value => Math.round(value * 100) / 100;

function makeTabs(rows) {
  const learners = new Map();
  for (const row of rows) {
    let learner = learners.get(row.user_id);
    if (!learner) {
      learner = { id: row.user_id, name: row.leaderboard_name, history: new Map() };
      learners.set(row.user_id, learner);
    }
    const key = `${row.exam}:${row.level}`;
    if (!learner.history.has(key)) learner.history.set(key, []);
    learner.history.get(key).push({ evidence: row.evidence });
  }

  const examsByMember = new Map();
  for (const learner of learners.values()) {
    const representatives = {};
    for (const [exam, definition] of Object.entries(exams)) {
      const levels = Array.from({ length: definition.levels }, (_, index) => {
        const level = index + 1;
        const history = learner.history.get(`${exam}:${level}`) ?? [];
        return { level, ...evaluateLevel(history) };
      });
      const firstGap = levels.findIndex(level => level.status !== "mastered");
      const highest = firstGap < 0 ? levels.length : firstGap;
      representatives[exam] = highest > 0
        ? { score: levels[highest - 1].score, level: highest }
        : null;
    }
    examsByMember.set(learner.id, { ...learner, representatives });
  }

  const tabs = {};
  for (const [key, examKeys] of Object.entries(moduleExams)) {
    const list = [];
    for (const learner of examsByMember.values()) {
      const representatives = examKeys.map(exam => learner.representatives[exam]);
      if (representatives.some(item => !item)) continue;
      list.push({
        id: learner.id,
        name: learner.name,
        score: round(representatives.reduce((sum, item) => sum + item.score, 0) / representatives.length),
        detail: Object.fromEntries(examKeys.map((exam, index) => [exam, representatives[index]])),
      });
    }
    tabs[key] = rank(list);
  }

  const overall = [];
  for (const learner of examsByMember.values()) {
    const moduleScores = {};
    let eligible = true;
    for (const [module, examKeys] of Object.entries(moduleExams)) {
      const representatives = examKeys.map(exam => learner.representatives[exam]);
      if (representatives.some(item => !item)) {
        eligible = false;
        break;
      }
      moduleScores[module] = {
        score: representatives.reduce((sum, item) => sum + item.score, 0) / representatives.length,
        detail: Object.fromEntries(examKeys.map((exam, index) => [exam, representatives[index]])),
      };
    }
    if (eligible) {
      overall.push({
        id: learner.id,
        name: learner.name,
        score: round(Object.values(moduleScores).reduce((sum, item) => sum + item.score, 0) / 4),
        detail: Object.fromEntries(Object.entries(moduleScores).map(([module, item]) => [module, { ...item, score: round(item.score) }])),
      });
    }
  }
  tabs.overall = rank(overall);
  return {
    disclaimer: "Xếp hạng theo Learning Mastery V1, không phải tổng XP. Điểm ở các Level khác nhau không đại diện cho cùng một độ khó.",
    tabs,
  };
}

function rank(list) {
  list.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "vi") || a.id.localeCompare(b.id));
  let previous;
  let rankNumber = 0;
  return list.slice(0, 10).map((entry, index) => {
    if (entry.score !== previous) rankNumber = index + 1;
    previous = entry.score;
    const { id, ...publicEntry } = entry;
    return { rank: rankNumber, ...publicEntry };
  });
}

async function loadRows(db) {
  const { results } = await db.prepare(`
    WITH verified AS (
      SELECT s.id, s.user_id, p.leaderboard_name, s.exam, s.level, s.finalized_at,
        CASE WHEN s.exam='tap-rhythm'
          THEN json_extract(s.settlement,'$.accuracy') / 100.0
          WHEN json_type(s.settlement,'$.correct')='integer'
            AND json_type(s.settlement,'$.skipped')='integer'
            AND json_type(s.settlement,'$.total')='integer'
            AND json_extract(s.settlement,'$.total')>0
            AND json_extract(s.settlement,'$.correct')>=0
            AND json_extract(s.settlement,'$.skipped')>=0
            AND json_extract(s.settlement,'$.correct')+json_extract(s.settlement,'$.skipped')<=json_extract(s.settlement,'$.total')
          THEN MAX(0.0,(json_extract(s.settlement,'$.correct')-0.5*json_extract(s.settlement,'$.skipped'))/json_extract(s.settlement,'$.total'))
        END AS evidence
      FROM scored_sessions s
      JOIN member_profiles p ON p.id=s.user_id
      WHERE p.role='student' AND p.leaderboard_opt_in=1
        AND p.leaderboard_name IS NOT NULL AND length(trim(p.leaderboard_name))>0
        AND s.finalized_at IS NOT NULL
        AND s.exam IN ('note-reading','rhythm-quiz','chord-visual','chord-ear','pitch-visual','pitch-ear','tap-rhythm')
        AND s.level BETWEEN 1 AND CASE WHEN s.exam='pitch-visual' THEN 5 ELSE 6 END
        AND json_extract(s.settlement,'$.completed')=1
        AND json_extract(s.settlement,'$.reason')='eligible'
        AND json_extract(s.settlement,'$.scoringVersion')=?
        AND (s.exam!='tap-rhythm' OR (json_type(s.settlement,'$.accuracy') IN ('real','integer') AND json_extract(s.settlement,'$.accuracy') BETWEEN 0 AND 100))
    ), ranked AS (
      SELECT *, ROW_NUMBER() OVER (PARTITION BY user_id,exam,level ORDER BY finalized_at DESC,id DESC) AS position
      FROM verified WHERE evidence BETWEEN 0 AND 1
    )
    SELECT user_id,leaderboard_name,exam,level,evidence FROM ranked WHERE position<=5
  `).bind(SCORING_VERSION).all();
  return results;
}

export async function readLeaderboard(db, now = Date.now()) {
  const cached = await db.prepare("SELECT updated_at,payload FROM leaderboard_cache WHERE cache_key=?")
    .bind(CACHE_KEY).first();
  if (cached && now - cached.updated_at < CACHE_TTL) {
    return { data: JSON.parse(cached.payload), generatedAt: cached.updated_at };
  }
  const data = makeTabs(await loadRows(db));
  await db.prepare(`INSERT INTO leaderboard_cache(cache_key,updated_at,payload) VALUES(?,?,?)
    ON CONFLICT(cache_key) DO UPDATE SET updated_at=excluded.updated_at,payload=excluded.payload`)
    .bind(CACHE_KEY, now, JSON.stringify(data)).run();
  return { data, generatedAt: now };
}

export async function handleLeaderboard(request, env) {
  if (request.method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET" } });
  try {
    const { data, generatedAt } = await readLeaderboard(env.DB);
    return Response.json({ ...data, generatedAt }, {
      headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=30", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return Response.json({ error: "Chưa tải được bảng xếp hạng." }, {
      status: 503,
      headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  }
}
