import { NOTE_CURRICULUM_VERSION } from "../client/src/modules/note-reading/curriculum.ts";
import { exams, SCORING_VERSION } from "../shared/scoring/v1.js";
import { evaluateLevel } from "./mastery.js";

export const LEADERBOARD_VERSION = 2;
const CACHE_KEY = "public-v2-note-curriculum-2";
const CACHE_TTL = 60_000;
const moduleExams = {
  note: ["note-reading"],
  rhythm: ["tap-rhythm", "rhythm-quiz"],
  chord: ["chord-visual", "chord-ear"],
  pitch: ["pitch-visual", "pitch-ear"],
};

function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a < 0n ? -a : a;
}
function rational(numerator, denominator = 1n) {
  const divisor = gcd(numerator, denominator);
  return { n: numerator / divisor, d: denominator / divisor };
}
function add(a, b) {
  return rational(a.n * b.d + b.n * a.d, a.d * b.d);
}
function divide(value, divisor) {
  return rational(value.n, value.d * BigInt(divisor));
}
function compare(a, b) {
  const delta = a.n * b.d - b.n * a.d;
  return delta < 0n ? -1 : delta > 0n ? 1 : 0;
}
function asNumber(value) {
  return Number(value.n) / Number(value.d);
}

function examResult(learner, exam, definition) {
  const levels = Array.from({ length: definition.levels }, (_, index) => {
    const level = index + 1;
    const history = learner.history.get(`${exam}:${level}`) ?? [];
    return { level, ...evaluateLevel(history) };
  });
  const mastered = levels.filter(level => level.status === "mastered");
  const levelWeightTotal = levels.reduce((sum, level) => sum + level.level, 0);
  // Mastery V1 stores MasteryScore to two decimal places. Represent those
  // scores in hundredths so ranking ties use exact integer rational arithmetic.
  const weightedHundredths = mastered.reduce(
    (sum, level) => sum + Math.round((level.score ?? 0) * 100) * level.level,
    0
  );
  const exactScore = rational(
    BigInt(weightedHundredths),
    BigInt(100 * levelWeightTotal)
  );
  return {
    exactScore,
    hasMasteredLevel: mastered.length > 0,
    detail: {
      score: asNumber(exactScore),
      masteredLevels: mastered.map(level => level.level),
      levelScores: levels.map(level => ({
        level: level.level,
        masteryScore: level.score,
        mastered: level.status === "mastered",
      })),
    },
  };
}

function average(values) {
  return divide(
    values.reduce((sum, value) => add(sum, value), rational(0n)),
    values.length
  );
}

function makeTabs(rows) {
  const learners = new Map();
  for (const row of rows) {
    let learner = learners.get(row.user_id);
    if (!learner) {
      learner = {
        id: row.user_id,
        name: row.leaderboard_name,
        history: new Map(),
      };
      learners.set(row.user_id, learner);
    }
    const key = `${row.exam}:${row.level}`;
    if (!learner.history.has(key)) learner.history.set(key, []);
    learner.history.get(key).push({ evidence: row.evidence });
  }

  const examsByMember = new Map();
  for (const learner of learners.values()) {
    const examResults = Object.fromEntries(
      Object.entries(exams).map(([exam, definition]) => [
        exam,
        examResult(learner, exam, definition),
      ])
    );
    examsByMember.set(learner.id, { ...learner, examResults });
  }

  const tabs = {};
  for (const [module, examKeys] of Object.entries(moduleExams)) {
    const list = [];
    for (const learner of examsByMember.values()) {
      const results = examKeys.map(exam => learner.examResults[exam]);
      if (results.some(result => !result.hasMasteredLevel)) continue;
      const exactScore = average(results.map(result => result.exactScore));
      list.push({
        id: learner.id,
        name: learner.name,
        exactScore,
        score: asNumber(exactScore),
        detail: Object.fromEntries(
          examKeys.map((exam, index) => [exam, results[index].detail])
        ),
      });
    }
    tabs[module] = rank(list);
  }

  const overall = [];
  for (const learner of examsByMember.values()) {
    const moduleScores = {};
    let eligible = true;
    for (const [module, examKeys] of Object.entries(moduleExams)) {
      const results = examKeys.map(exam => learner.examResults[exam]);
      if (results.some(result => !result.hasMasteredLevel)) {
        eligible = false;
        break;
      }
      const exactScore = average(results.map(result => result.exactScore));
      moduleScores[module] = {
        exactScore,
        score: asNumber(exactScore),
        detail: Object.fromEntries(
          examKeys.map((exam, index) => [exam, results[index].detail])
        ),
      };
    }
    if (eligible) {
      const exactScore = average(
        Object.values(moduleScores).map(value => value.exactScore)
      );
      overall.push({
        id: learner.id,
        name: learner.name,
        exactScore,
        score: asNumber(exactScore),
        detail: Object.fromEntries(
          Object.entries(moduleScores).map(([module, value]) => [
            module,
            {
              score: value.score,
              detail: value.detail,
            },
          ])
        ),
      });
    }
  }
  tabs.overall = rank(overall);
  return {
    leaderboardVersion: LEADERBOARD_VERSION,
    disclaimer:
      "Điểm được tính từ các Level đã thành thạo, có trọng số tăng theo độ khó.",
    tabs,
  };
}

function rank(list) {
  list.sort(
    (a, b) =>
      compare(b.exactScore, a.exactScore) ||
      a.name.localeCompare(b.name, "vi") ||
      a.id.localeCompare(b.id)
  );
  let previous;
  let rankNumber = 0;
  return list.slice(0, 10).map((entry, index) => {
    if (!previous || compare(entry.exactScore, previous) !== 0)
      rankNumber = index + 1;
    previous = entry.exactScore;
    const { id, exactScore, ...publicEntry } = entry;
    return { rank: rankNumber, ...publicEntry };
  });
}

async function loadRows(db) {
  const { results } = await db
    .prepare(
      `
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
        AND (s.exam!='note-reading' OR json_extract(s.configuration,'$.curriculumVersion')=?)
        AND json_extract(s.settlement,'$.completed')=1
        AND json_extract(s.settlement,'$.reason')='eligible'
        AND json_extract(s.settlement,'$.scoringVersion')=?
        AND (s.exam!='tap-rhythm' OR (json_type(s.settlement,'$.accuracy') IN ('real','integer') AND json_extract(s.settlement,'$.accuracy') BETWEEN 0 AND 100))
    ), ranked AS (
      SELECT *, ROW_NUMBER() OVER (PARTITION BY user_id,exam,level ORDER BY finalized_at DESC,id DESC) AS position
      FROM verified WHERE evidence BETWEEN 0 AND 1
    )
    SELECT user_id,leaderboard_name,exam,level,evidence FROM ranked WHERE position<=5
  `
    )
    .bind(NOTE_CURRICULUM_VERSION, SCORING_VERSION)
    .all();
  return results;
}

export async function readLeaderboard(db, now = Date.now()) {
  const cached = await db
    .prepare(
      "SELECT updated_at,payload FROM leaderboard_cache WHERE cache_key=?"
    )
    .bind(CACHE_KEY)
    .first();
  if (cached && now - cached.updated_at < CACHE_TTL) {
    const data = JSON.parse(cached.payload);
    if (data.leaderboardVersion === LEADERBOARD_VERSION)
      return { data, generatedAt: cached.updated_at };
  }
  const data = makeTabs(await loadRows(db));
  await db
    .prepare(
      `INSERT INTO leaderboard_cache(cache_key,updated_at,payload) VALUES(?,?,?)
    ON CONFLICT(cache_key) DO UPDATE SET updated_at=excluded.updated_at,payload=excluded.payload`
    )
    .bind(CACHE_KEY, now, JSON.stringify(data))
    .run();
  return { data, generatedAt: now };
}

export async function handleLeaderboard(request, env) {
  if (request.method !== "GET")
    return new Response(null, { status: 405, headers: { Allow: "GET" } });
  try {
    const { data, generatedAt } = await readLeaderboard(env.DB);
    return Response.json(
      { ...data, generatedAt },
      {
        headers: {
          "Cache-Control": "public, max-age=30, stale-while-revalidate=30",
          "X-Content-Type-Options": "nosniff",
        },
      }
    );
  } catch {
    return Response.json(
      { error: "Chưa tải được bảng xếp hạng." },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      }
    );
  }
}
