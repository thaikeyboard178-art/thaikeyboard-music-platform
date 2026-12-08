import { expect, it } from "vitest";
import { evaluateLevel, summarizeMasteryLevels } from "../worker/mastery.js";
import { handleMember } from "../worker/member.js";
import { handleAdmin } from "../worker/admin.js";
import { testBindings } from "./testBindings";

const values = (...xs: number[]) => xs.map(evidence => ({ evidence }));
it("gates conclusions at five sessions, uses weights 5..1, and ignores older evidence", () => {
  for (let n = 0; n < 5; n++) {
    const actual = evaluateLevel(values(...Array(n).fill(1)));
    expect(actual).toMatchObject({
      score: n ? 100 : null,
      confidence: n < 3 ? "insufficient" : "evaluating",
      status: null,
      trend: null,
    });
  }
  expect(evaluateLevel(values(0.95, 0.9, 0.85, 0.8, 0.7, 0))).toMatchObject({
    score: 88,
    status: "mastered",
    trend: "improving",
  });
  expect(evaluateLevel(values(0.9, 0.9, 0.95, 0.95, 0.95))).toMatchObject({
    trend: "attention",
    trendDelta: -5,
  });
  expect(evaluateLevel(values(1, 1, 1, 1, 1))).toMatchObject({
    score: 100,
    trend: "stable",
    status: "mastered",
  });
  expect(evaluateLevel(values(0, 0, 0, 0, 0))).toMatchObject({
    score: 0,
    status: "reinforce",
  });
});

it("keeps highest and continuous mastery separate and weights only mastered Levels", () => {
  const gaps = [
    { level: 1, status: "mastered", score: 90 },
    { level: 2, status: "mastered", score: 92 },
    { level: 3, status: "solid", score: 70 },
    { level: 4, status: "mastered", score: 88 },
    { level: 5, status: null, score: null },
    { level: 6, status: "mastered", score: 95 },
  ];
  expect(summarizeMasteryLevels(gaps)).toMatchObject({ highestMasteredLevel: 6, continuousMasteredLevel: 2, hasMasteredLevel: true, leaderboardScore: 1196 / 21 });
  expect(summarizeMasteryLevels([
    { level: 1, status: null, score: null }, { level: 2, status: null, score: null },
    { level: 3, status: null, score: null }, { level: 4, status: null, score: null },
    { level: 5, status: null, score: null }, { level: 6, status: "mastered", score: 95 },
  ])).toMatchObject({ highestMasteredLevel: 6, continuousMasteredLevel: 0, leaderboardScore: 570 / 21 });
  expect(summarizeMasteryLevels(Array.from({ length: 5 }, (_, i) => ({ level: i + 1, status: "mastered", score: 90 }))).leaderboardScore).toBe(90);
});

it("uses only verified evidence, partitions by user/exam/level, and preserves authenticated access boundaries", async () => {
  const { env, sqlite } = testBindings();
  for (const [id, role] of [
    ["a", "student"],
    ["b", "student"],
    ["admin", "admin"],
  ])
    sqlite
      .prepare(
        "INSERT INTO member_profiles(id,display_name,role,created_at,updated_at) VALUES(?,?,?,1,1)"
      )
      .run(id, id, role);
  let revision = 0;
  function insert(
    exam: string,
    level: number,
    fields: object = {},
    user: string | null = "a"
  ) {
    revision++;
    sqlite
      .prepare(
        "INSERT INTO scored_sessions(id,user_id,exam,level,started_at,finalized_at,deck,settlement) VALUES(?,?,?,?,1,?,'[]',?)"
      )
      .run(
        String(revision),
        user,
        exam,
        level,
        revision,
        JSON.stringify({
          completed: true,
          reason: "eligible",
          scoringVersion: "unified-xp-v1",
          total: 10,
          correct: 10,
          skipped: 0,
          earnedXP: 9999,
          ...fields,
        })
      );
  }
  insert("note-reading", 6);
  const tag = () => sqlite.exec(`UPDATE scored_sessions SET configuration='{"curriculumVersion":2}' WHERE exam='note-reading' AND level<>6`);
  for (let i = 0; i < 22; i++) insert("note-reading", 1);
  for (let i = 0; i < 5; i++) insert("note-reading", 3);
  insert("note-reading", 1, { correct: 0, reason: "unverified" });
  insert("note-reading", 1, { correct: 0, completed: false });
  insert("note-reading", 1, { correct: 0, reason: "practice" });
  insert("note-reading", 1, { correct: 0, scoringVersion: "legacy" });
  insert("note-reading", 1, { correct: 0 }, "b");
  insert("note-reading", 1, { correct: 0 }, null);
  tag();
  insert("pitch-visual", 6);
  insert("absolute-pitch", 1);
  insert("chord-visual", 1, { correct: 7, skipped: 1 });
  insert("chord-ear", 1, { correct: 0, skipped: 8 });
  insert("tap-rhythm", 1, { accuracy: 87.5 });
  insert("rhythm-quiz", 1, { correct: 5 });
  function request(path: string, owner?: string, method = "GET") {
    return new Request("https://site.test" + path, {
      method,
      headers: owner
        ? {
            "oai-authenticated-user-id": owner,
            "oai-authenticated-user-email": owner + "@test.invalid",
            "X-Member-Account": owner,
            "Content-Type": "application/json",
          }
        : {},
    });
  }
  const url = "/api/member/mastery?userId=b";
  expect((await handleMember(request(url), env)).status).toBe(401);
  expect((await handleMember(request(url, "a", "POST"), env)).status).toBe(404);
  const data = await (await handleMember(request(url, "a"), env)).json();
  expect(data.exams).toHaveLength(7);
  const get = (id: string) => data.exams.find(x => x.exam === id);
  expect(get("note-reading")).toMatchObject({ highestMasteredLevel: 3, continuousMasteredLevel: 1, leaderboardScore: 400 / 21 });
  expect(get("note-reading").levels[0]).toMatchObject({
    count: 22,
    score: 100,
  });
  expect(get("note-reading").levels[0].history).toHaveLength(20);
  expect(get("note-reading").levels[2].status).toBe("mastered");
  expect(get("pitch-visual").levels).toHaveLength(5);
  expect(get("chord-visual").levels[0].score).toBe(65);
  expect(get("chord-ear").levels[0].score).toBe(0);
  expect(get("tap-rhythm").levels[0].score).toBe(87.5);
  expect(get("rhythm-quiz").levels[0].score).toBe(50);
  const adminUrl = "/api/admin/member?id=a";
  expect((await handleAdmin(request(adminUrl, "b"), env)).status).toBe(403);
  expect(
    (await (await handleAdmin(request(adminUrl, "admin"), env)).json()).mastery
  ).toEqual(data);
});
