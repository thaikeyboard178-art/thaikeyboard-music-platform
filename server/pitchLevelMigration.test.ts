import { expect, it } from "vitest";
import { testBindings } from "./testBindings";
// @ts-expect-error Worker modules are JavaScript.
import { migratePitchVisualLevels } from "../worker/pitchLevelMigration.js";
// @ts-expect-error Worker modules are JavaScript.
import { handleMember } from "../worker/member.js";

it("moves saved Pitch Visual work up one Level once, keeping awards and every other exam", async () => {
  const { env, sqlite } = testBindings();
  sqlite.exec(`
    INSERT INTO member_profiles(id,display_name,role,created_at,updated_at) VALUES ('member','Học viên','student',1,1);
    INSERT INTO scored_sessions(id,user_id,exam,level,started_at,deck,configuration,finalized_at,settlement) VALUES
      ('v1','member','pitch-visual',1,1,'[]','{"level":2}',2,'{"earnedXP":20}'),
      ('v5','member','pitch-visual',5,1,'[]','{"level":6}',NULL,NULL),
      ('e1','member','pitch-ear',1,1,'[]','{"level":1}',2,'{"earnedXP":20}');
    INSERT INTO practice_sessions(user_id,id,module,mode,level,started_at,completed_at,status,total,scoring_version,configuration,details) VALUES
      ('member','p1','pitch-interval','visual','1',1,2,'completed',10,'v1','{"level":2}','{}'),
      ('member','xp-v5','pitch-interval','visual','5',1,2,'completed',10,'v1','{}','{}'),
      ('member','p-ear','pitch-interval','ear','1',1,2,'completed',10,'v1','{"level":1}','{}'),
      ('member','p-chord','chord-recognition','visual','1',1,2,'completed',10,'v1','{}','{}');
    INSERT INTO leaderboard_cache VALUES ('old',1,'[]');
  `);
  await Promise.all([migratePitchVisualLevels(env.DB), migratePitchVisualLevels(env.DB)]);
  await migratePitchVisualLevels(env.DB);
  expect(sqlite.prepare("SELECT id, level, json_extract(configuration,'$.level') AS setting, json_extract(settlement,'$.earnedXP') AS xp FROM scored_sessions ORDER BY id").all()).toEqual([
    { id: "e1", level: 1, setting: 1, xp: 20 },
    { id: "v1", level: 2, setting: 2, xp: 20 },
    { id: "v5", level: 6, setting: 6, xp: null },
  ]);
  expect(sqlite.prepare("SELECT id, level FROM practice_sessions ORDER BY id").all()).toEqual([
    { id: "p-chord", level: "1" },
    { id: "p-ear", level: "1" },
    { id: "p1", level: "2" },
    { id: "xp-v5", level: "6" },
  ]);
  expect(sqlite.prepare("SELECT * FROM leaderboard_cache").all()).toEqual([]);
  sqlite.close();
});

it("files a Visual practice queued by the previous client under the Level it was played at", async () => {
  const { env, sqlite } = testBindings();
  const save = (id: string, level: string, setting: number | string) => handleMember(new Request("https://site.test/api/member/sessions", {
    method: "POST",
    headers: {
      "oai-authenticated-user-id": "member",
      "oai-authenticated-user-email": "member@test.invalid",
      "X-Member-Account": "member",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      id, module: "pitch-interval", mode: "visual", level, startedAt: 1000, completedAt: 2000,
      status: "completed", total: 5, answered: 5, correct: 5, skipped: 0, score: 100,
      scoringVersion: "pitch-accuracy-v1", configuration: { level: setting }, details: {},
    }),
  }), env);
  for (const [id, level, setting] of [["queued", "1", 2], ["new", "1", 1], ["mixed", "mixed", "mixed"]] as const) {
    expect((await save(id, level, setting)).status).toBe(201);
    expect((await save(id, level, setting)).status).toBe(200);
  }
  expect(sqlite.prepare("SELECT id, level FROM practice_sessions ORDER BY id").all()).toEqual([
    { id: "mixed", level: "mixed" },
    { id: "new", level: "1" },
    { id: "queued", level: "2" },
  ]);
  sqlite.close();
});
