import { beforeEach, afterEach, expect, it } from "vitest";
import { handleMember } from "../worker/member.js";
import { testBindings } from "./testBindings";

let env: ReturnType<typeof testBindings>["env"];
let sqlite: ReturnType<typeof testBindings>["sqlite"];

function call(
  user: string | null,
  path = "",
  method = "GET",
  body?: unknown,
  headers?: Record<string, string>
) {
  const identity: Record<string, string> = user
    ? {
        "oai-authenticated-user-id": user,
        "oai-authenticated-user-email": user + "@example.test",
        "oai-authenticated-user-full-name": encodeURIComponent("Thành viên"),
        "oai-authenticated-user-full-name-encoding": "percent-encoded-utf-8",
        "X-Member-Account": user,
      }
    : {};
  return handleMember(
    new Request("https://example.test/api/member" + path, {
      method,
      headers: { "Content-Type": "application/json", ...identity, ...headers },
      body: body ? JSON.stringify(body) : undefined,
    }),
    env
  );
}
const session = {
  id: "sample-1",
  module: "pitch-interval",
  mode: "ear",
  level: "1",
  startedAt: 1000,
  completedAt: 2000,
  status: "completed",
  total: 10,
  answered: 5,
  correct: 4,
  skipped: 1,
  score: 80,
  scoringVersion: "pitch-v1",
  configuration: { count: 10 },
  details: { items: [{ question: "Mi", answer: "Mi" }] },
};
beforeEach(() => {
  ({ sqlite, env } = testBindings());
});
afterEach(() => sqlite.close());
it("guards private routes for anonymous/expired credentials and sends uncacheable responses", async () => {
  const guest = await call(null);
  expect(await guest.json()).toEqual({ user: null });
  expect(guest.headers.get("Cache-Control")).toContain("no-store");
  for (const [path, method] of [
    ["/sessions", "GET"],
    ["/sessions", "POST"],
    ["/sessions/sample", "GET"],
    ["/progress", "GET"],
    ["", "PATCH"],
  ]) {
    expect((await call(null, path, method)).status).toBe(401);
  }
});
it("registers student profiles, persists edits, rejects privilege escalation and cross-account writes", async () => {
  expect((await (await call("a")).json()).user).toMatchObject({
    id: "a",
    role: "student",
    name: "Thành viên",
  });
  expect((await call("a", "", "PATCH", { name: "Học viên" })).status).toBe(200);
  expect(
    (await call("a", "", "PATCH", { name: "x", role: "admin" })).status
  ).toBe(400);
  expect(
    (await call("a", "", "PATCH", { name: "x" }, { "X-Member-Account": "b" }))
      .status
  ).toBe(409);
  expect(
    (
      await call(
        "a",
        "",
        "PATCH",
        { name: "x" },
        { Origin: "https://other.test" }
      )
    ).status
  ).toBe(403);
  expect((await (await call("a")).json()).user).toMatchObject({
    name: "Học viên",
    role: "student",
  });
  expect(
    (await call("a", "/sessions", "POST", { ...session, user_id: "b" })).status
  ).toBe(400);
});
it("retries safely, persists native results across requests, and isolates histories with identical session IDs", async () => {
  expect((await call("a", "/sessions", "POST", session)).status).toBe(201);
  expect((await call("a", "/sessions", "POST", session)).status).toBe(200);
  expect(
    (await call("a", "/sessions", "POST", { ...session, score: 5 })).status
  ).toBe(409);
  expect((await call("b", "/sessions/sample-1")).status).toBe(404);
  expect(
    (await (await call("b", "/sessions?user_id=a")).json()).items
  ).toHaveLength(0);
  expect((await (await call("b", "/progress")).json()).totalSessions).toBe(0);
  expect(
    (await call("b", "/sessions", "POST", { ...session, score: 25 })).status
  ).toBe(201);
  expect(
    (await (await call("a", "/sessions/sample-1")).json()).session
  ).toEqual({ ...session, curriculumVersion: null, learningMode: "legacy", exam: null, earnedXP: null, sessionScore: null });
  expect(
    (await (await call("b", "/sessions/sample-1")).json()).session.score
  ).toBe(25);
});
it("separates levels, modes, scoring versions, and unscored early ends; paginates with tied timestamps", async () => {
  for (let i = 0; i < 28; i++) {
    const s = {
      ...session,
      id: "practice-" + i,
      mode: i % 3 === 0 ? "visual" : "ear",
      level: i === 4 ? "2" : "1",
      scoringVersion: i === 5 ? "pitch-v2" : "pitch-v1",
      status: i === 27 ? "ended-early" : "completed",
      score: i === 27 ? null : 80,
    };
    expect((await call("a", "/sessions", "POST", s)).status).toBe(201);
  }
  const first = await (await call("a", "/sessions")).json();
  const rest = await (
    await call("a", "/sessions?cursor=" + encodeURIComponent(first.nextCursor))
  ).json();
  expect(new Set([...first.items, ...rest.items].map(x => x.id)).size).toBe(28);
  expect(rest.nextCursor).toBeNull();
  const filtered = await (
    await call("a", "/sessions?module=pitch-interval&level=2&from=1999&to=2000")
  ).json();
  expect(filtered.items.map(x => x.id)).toEqual(["practice-4"]);
  const summary = await (await call("a", "/progress")).json();
  expect(summary.totalSessions).toBe(28);
  expect(summary.groups).toHaveLength(4);
  expect(summary.groups.find(g => g.level === "2")).toMatchObject({
    count: 1,
    bestScore: 80,
    latestConfiguration: { count: 10 },
  });
  expect(
    (await (await call("a", "/sessions/practice-27")).json()).session.score
  ).toBeNull();
});

it("keeps native tap results distinct from question counts and rejects a fabricated zero for unanswered questions", async () => {
  const tap = {
    ...session,
    module: "rhythm-training",
    mode: "tap-practice",
    total: 2,
    answered: null,
    correct: null,
    skipped: null,
    scoringVersion: "tap-onset-two-rounds-v1",
    score: 85.5,
    details: {
      roundsPlayed: 1,
      rounds: [
        { round: 1, score: null },
        { round: 2, score: 85.5 },
      ],
    },
  };
  expect((await call("a", "/sessions", "POST", tap)).status).toBe(201);
  const summary = await (await call("a", "/progress")).json();
  expect(summary.totalAnswered).toBe(0);
  expect(summary.groups[0].latestScore).toBe(85.5);
  const empty = {
    ...session,
    total: 10,
    correct: 0,
    answered: 0,
    skipped: 0,
    status: "ended-early",
    id: "unplayed",
  };
  expect(
    (await call("a", "/sessions", "POST", { ...empty, score: 0 })).status
  ).toBe(400);
  expect(
    (await call("a", "/sessions", "POST", { ...empty, score: null })).status
  ).toBe(201);
});

it("rejects new Bonus 2/2 sessions and preserves legacy history", async () => {
  await call("a");
  const bonus = { ...session, id: "old-bonus", module: "rhythm-training",
    mode: "tap-practice", level: "bonus", configuration: { track: "bonus", meter: { numerator: 2, denominator: 2 } } };
  expect((await call("a", "/sessions", "POST", bonus)).status).toBe(400);
  sqlite.prepare(`INSERT INTO practice_sessions(user_id,id,module,mode,level,started_at,completed_at,status,total,
    answered,correct,skipped,score,scoring_version,configuration,details)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    "a", bonus.id, bonus.module, bonus.mode, bonus.level, bonus.startedAt, bonus.completedAt,
    bonus.status, bonus.total, bonus.answered, bonus.correct, bonus.skipped, bonus.score,
    bonus.scoringVersion, JSON.stringify(bonus.configuration), JSON.stringify(bonus.details)
  );
  const old = await call("a", "/sessions/old-bonus");
  expect(old.status).toBe(200);
  expect((await old.json()).session).toMatchObject({ level: "bonus" });
  expect((await call("a", "/sessions", "POST", bonus)).status).toBe(200);
});
