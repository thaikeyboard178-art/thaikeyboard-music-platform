import { afterEach, beforeEach, expect, it } from "vitest";
import { handleLeaderboard } from "../worker/leaderboard.js";
import { handleMember } from "../worker/member.js";
import { testBindings } from "./testBindings";

const exams = ["note-reading", "tap-rhythm", "rhythm-quiz", "chord-visual", "chord-ear", "pitch-visual", "pitch-ear"];
let env: ReturnType<typeof testBindings>["env"];
let sqlite: ReturnType<typeof testBindings>["sqlite"];
let serial = 1;
beforeEach(() => { ({ env, sqlite } = testBindings()); serial = 1; });
afterEach(() => sqlite.close());

function learner(id: string, name: string, optIn = true) {
  sqlite.prepare(`INSERT INTO member_profiles(id,display_name,role,created_at,updated_at,leaderboard_opt_in,leaderboard_name)
    VALUES(?,?,'student',1,1,?,?)`).run(id, "private " + id, optIn ? 1 : 0, optIn ? name : null);
}
function session(user: string | null, exam: string, level: number, evidence: number, suffix: string, reason = "eligible") {
  const tap = exam === "tap-rhythm";
  sqlite.prepare(`INSERT INTO scored_sessions(id,user_id,exam,level,started_at,finalized_at,deck,settlement)
    VALUES(?,?,?,?,1,?,'[]',?)`).run(`${user ?? "guest"}-${exam}-${level}-${suffix}`, user, exam, level, serial++,
    JSON.stringify({ completed: true, reason, scoringVersion: "unified-xp-v1", accuracy: tap ? evidence : undefined,
      total: 10, correct: tap ? undefined : evidence === 100 ? 10 : 8, skipped: 0, earnedXP: 9999 }));
}
function qualify(user: string, tapAccuracy = 100) {
  for (const exam of exams) for (const level of [1, 2]) for (let n = 0; n < 5; n++) {
    const score = exam === "tap-rhythm" ? tapAccuracy : 100;
    session(user, exam, level, score, String(n));
  }
}
async function boards() {
  const response = await handleLeaderboard(new Request("https://site.test/api/leaderboard"), env);
  expect(response.status).toBe(200);
  return response.json();
}

it("computes module means and equal-weight overall from each exam's highest continuously mastered level", async () => {
  learner("a", "Học viên A");
  learner("b", "Học viên B");
  learner("hidden", "Không đồng ý", false);
  qualify("a", 90);
  qualify("b", 100);
  qualify("hidden", 100);
  // Higher unmastered scores are not used as representatives.
  for (let n = 0; n < 5; n++) session("a", "note-reading", 3, 0, "low-" + n);
  // An unverified row must never enter the evidence history.
  session("a", "note-reading", 2, 100, "bad", "unverified");

  const result = await boards();
  expect(result.tabs.note.find((row: any) => row.name === "Học viên B")).toMatchObject({ score: 100, rank: 1 });
  expect(result.tabs.note.find((row: any) => row.name === "Học viên A")).toMatchObject({ score: 100, rank: 1 });
  expect(result.tabs.rhythm.find((row: any) => row.name === "Học viên A")).toMatchObject({ score: 95, detail: { "tap-rhythm": { level: 2, score: 90 } } });
  expect(result.tabs.overall.find((row: any) => row.name === "Học viên A")).toMatchObject({ score: 98.75 });
  expect(result.tabs.overall.find((row: any) => row.name === "Học viên A").detail.rhythm.detail["tap-rhythm"].level).toBe(2);
  expect(JSON.stringify(result)).not.toContain("private a");
  expect(JSON.stringify(result)).not.toContain("@test");
  expect(result.tabs.overall.some((row: any) => row.name === "Không đồng ý")).toBe(false);
  expect(result.tabs.note.find((row: any) => row.name === "Học viên A").detail["note-reading"].level).toBe(2);
});

it("requires every exam for module and all modules for overall; caps to ten and assigns tied ranks", async () => {
  const names = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K"];
  for (let i = 0; i < names.length; i++) {
    learner("tie-" + i, names[i]);
    qualify("tie-" + i);
  }
  learner("incomplete", "Thiếu dữ liệu");
  for (let n = 0; n < 5; n++) session("incomplete", "note-reading", 1, 100, String(n));
  learner("level-two-only", "Chỉ có Level 2");
  for (let n = 0; n < 5; n++) session("level-two-only", "note-reading", 2, 100, String(n));
  const result = await boards();
  expect(result.tabs.note).toHaveLength(10);
  expect(result.tabs.rhythm).toHaveLength(10);
  expect(result.tabs.overall).toHaveLength(10);
  expect(result.tabs.overall[0].rank).toBe(1);
  expect(result.tabs.overall[1].rank).toBe(1);
  expect(result.tabs.overall[2].rank).toBe(1);
  expect(result.tabs.overall.some((row: any) => row.name === "Thiếu dữ liệu")).toBe(false);
  expect(result.tabs.note.some((row: any) => row.name === "Chỉ có Level 2")).toBe(false);
});

it("defaults to private, requires explicit consent, rejects contact details, and invalidates cached boards on opt-out", async () => {
  const request = (body: object) => handleMember(new Request("https://site.test/api/member/leaderboard", {
    method: "PATCH", headers: { "Content-Type": "application/json", "X-Member-Account": "new",
      "oai-authenticated-user-id": "new", "oai-authenticated-user-email": "new@example.test" }, body: JSON.stringify(body),
  }), env);
  await boards(); // Warm an empty public cache before the learner opts in.
  expect((await request({ optIn: true, publicName: "New Student" })).status).toBe(200);
  for (let n = 0; n < 5; n++) session("new", "note-reading", 1, 100, String(n));
  expect((await boards()).tabs.note.some((entry: any) => entry.name === "New Student")).toBe(true);
  let row = sqlite.prepare("SELECT leaderboard_opt_in,leaderboard_name FROM member_profiles WHERE id='new'").get();
  expect(row).toEqual({ leaderboard_opt_in: 1, leaderboard_name: "New Student" });
  expect((await request({ optIn: true, publicName: "name@example.com" })).status).toBe(400);
  expect((await request({ optIn: false, publicName: null })).status).toBe(200);
  expect((await boards()).tabs.note.some((entry: any) => entry.name === "New Student")).toBe(false);
  row = sqlite.prepare("SELECT leaderboard_opt_in,leaderboard_name FROM member_profiles WHERE id='new'").get();
  expect(row).toEqual({ leaderboard_opt_in: 0, leaderboard_name: null });
});
