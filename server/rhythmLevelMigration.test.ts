import { expect, it } from "vitest";
import { testBindings } from "./testBindings";
// @ts-expect-error Worker modules are JavaScript.
import { migrateRhythmLevelOrder } from "../worker/rhythmLevelMigration.js";
// @ts-expect-error Worker modules are JavaScript.
import { handleMember } from "../worker/member.js";

it("moves both Rhythm exam levels and their history once while preserving awards and other exams", async () => {
  const { env, sqlite } = testBindings();
  sqlite.exec(`
    INSERT INTO member_profiles(id,display_name,role,created_at,updated_at)
      VALUES ('member','Học viên','student',1,1);
    INSERT INTO scored_sessions(id,user_id,exam,level,started_at,deck,configuration,finalized_at,settlement) VALUES
      ('tap5','member','tap-rhythm',5,1,'{"configuration":{"track":5},"exercise":{"id":"saved-tap","track":5}}',NULL,2,'{"earnedXP":100,"accuracy":100}'),
      ('tap6','member','tap-rhythm',6,1,'{"configuration":{"track":6},"exercise":{"id":"active-tap","track":6}}',NULL,NULL,NULL),
      ('quiz5','member','rhythm-quiz',5,1,'[{"correct":"l5-saved"}]','{"track":5,"questionCount":10}',2,'{"earnedXP":90}'),
      ('quiz6','member','rhythm-quiz',6,1,'[{"correct":"l6-saved"}]',NULL,2,'{"earnedXP":120}'),
      ('pitch5','member','pitch-visual',5,1,'[]',NULL,2,'{"earnedXP":100}');
    INSERT INTO practice_sessions(user_id,id,module,mode,level,started_at,completed_at,status,total,scoring_version,configuration,details) VALUES
      ('member','p-tap','rhythm-training','tap-practice','5',1,2,'completed',2,'v1','{"track":5,"bars":2}','{"exerciseId":"saved-tap"}'),
      ('member','xp-quiz6','rhythm-training','rhythm-quiz','6',1,2,'completed',10,'v1','{"settings":{"track":6}}','{"xp":{"earnedXP":120}}'),
      ('member','p-chord','chord-recognition','visual','5',1,2,'completed',10,'v1','{"track":5}','{}');
    INSERT INTO leaderboard_cache VALUES ('v2',1,'[]');
  `);
  await Promise.all([migrateRhythmLevelOrder(env.DB), migrateRhythmLevelOrder(env.DB)]);
  await migrateRhythmLevelOrder(env.DB);
  expect(sqlite.prepare(`
    SELECT id, level, json_extract(deck,'$.exercise.track') AS tap,
      json_extract(deck,'$.configuration.track') AS ticket,
      json_extract(configuration,'$.track') AS quiz,
      json_extract(settlement,'$.earnedXP') AS xp
    FROM scored_sessions ORDER BY id
  `).all()).toEqual([
    { id: "pitch5", level: 5, tap: null, ticket: null, quiz: null, xp: 100 },
    { id: "quiz5", level: 6, tap: null, ticket: null, quiz: 6, xp: 90 },
    { id: "quiz6", level: 5, tap: null, ticket: null, quiz: null, xp: 120 },
    { id: "tap5", level: 6, tap: 6, ticket: 6, quiz: null, xp: 100 },
    { id: "tap6", level: 5, tap: 5, ticket: 5, quiz: null, xp: null },
  ]);
  expect(sqlite.prepare("SELECT id, level, configuration, details FROM practice_sessions ORDER BY id").all()).toEqual([
    { id: "p-chord", level: "5", configuration: '{"track":5}', details: "{}" },
    { id: "p-tap", level: "6", configuration: '{"track":6,"bars":2}', details: '{"exerciseId":"saved-tap"}' },
    { id: "xp-quiz6", level: "5", configuration: '{"settings":{"track":5}}', details: '{"xp":{"earnedXP":120}}' },
  ]);
  expect(sqlite.prepare("SELECT * FROM leaderboard_cache").all()).toEqual([]);
  expect(sqlite.prepare("SELECT COUNT(*) AS count FROM data_updates").get()?.count).toBe(1);
  sqlite.close();
});

it("saves a queued Practice attempt and a new attempt under their content's new Level", async () => {
  const { env, sqlite } = testBindings();
  const session = {
    module: "rhythm-training", mode: "rhythm-quiz", level: "5",
    startedAt: 1000, completedAt: 2000, status: "completed",
    total: 4, answered: 4, correct: 4, skipped: 0,
    score: 100, scoringVersion: "rhythm-quiz-accuracy-v1", details: {},
  };
  for (const [id, configuration] of [
    ["queued", { track: 5, learningMode: "practice" }],
    ["new", { rhythmLevelOrder: 2, track: 5, learningMode: "practice" }],
  ] as const) {
    const request = () => handleMember(new Request("https://site.test/api/member/sessions", {
      method: "POST",
      headers: {
        "oai-authenticated-user-id": "member",
        "oai-authenticated-user-email": "member@test.invalid",
        "X-Member-Account": "member",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...session, id, configuration }),
    }), env);
    expect((await request()).status).toBe(201);
    expect((await request()).status).toBe(200);
  }
  expect(sqlite.prepare("SELECT id, level, json_extract(configuration,'$.track') AS track FROM practice_sessions ORDER BY id").all()).toEqual([
    { id: "new", level: "5", track: 5 },
    { id: "queued", level: "6", track: 6 },
  ]);
  sqlite.close();
});
