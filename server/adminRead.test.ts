import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import type { DatabaseSync as SQLite } from "node:sqlite";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { readAdmin } from "../worker/adminRead.js";
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
const hour = 3_600_000,
  day = 24 * hour;
const now = Date.parse("2026-11-22T00:12:00+07:00");
let sql: SQLite;
const db = {
  async batch(queries: {all: () => Promise<unknown>}[]) { return Promise.all(queries.map(q => q.all())); },
  prepare(query: string) {
    const s = sql.prepare(query);
    return {
      bind(...args: (string | number | null)[]) {
        return {
          async all() {
            return { results: s.all(...args) };
          },
          async first() {
            return s.get(...args) ?? null;
          },
        };
      },
    };
  },
};
const read = (section: string, params: Record<string, string> = {}) =>
  readAdmin(db, section, new URLSearchParams(params));
function member(id: string, when: number, name = id, role = "student") {
  sql
    .prepare(
      "INSERT INTO member_profiles(id,display_name,role,email,created_at,updated_at) VALUES(?,?,?,?,?,?)"
    )
    .run(id, name, role, id + "@example.test", when, when);
}
function session(
  owner: string,
  id: string,
  when: number,
  score: number | null,
  mode = "ear",
  level = "1",
  module = "pitch-interval",
  status = "completed"
) {
  sql
    .prepare(
      `INSERT INTO practice_sessions(user_id,id,module,mode,level,started_at,completed_at,status,total,answered,correct,skipped,score,scoring_version,configuration,details)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,'v1','{}','{}')`
    )
    .run(
      owner,
      id,
      module,
      mode,
      level,
      when - 1,
      when,
      status,
      5,
      score === null ? null : 1,
      score === null ? null : 0,
      0,
      score
    );
}
beforeEach(() => {
  vi.spyOn(Date, "now").mockReturnValue(now);
  sql = new DatabaseSync(":memory:");
  for (const file of [
    "0000_member_foundation.sql",
    "0001_admin_management.sql", "0002_scored_sessions.sql", "0004_scored_session_configuration.sql",
  ])
    sql.exec(
      readFileSync(new URL("../drizzle/" + file, import.meta.url), "utf8")
    );
});
afterEach(() => {
  sql.close();
  vi.restoreAllMocks();
});
it("returns four empty module groups and thirty explicit VN calendar dates", async () => {
  const o = await read("overview");
  expect(o.modules).toHaveLength(4);
  expect(o.trend).toHaveLength(30);
  expect(o.trend[0]).toEqual({ day: "2026-10-24", members: 0, sessions: 0 });
  expect(o.trend.at(-1)).toEqual({
    day: "2026-11-22",
    members: 0,
    sessions: 0,
  });
  expect(o.sessions).toMatchObject({ total: 0, completed: 0, endedEarly: 0 });
  expect(await read("system")).toMatchObject({
    db: "ok",
    members: 0,
    sessions: 0,
    lastAt: null,
    checkedAt: now,
  });
});
it("counts active people once and respects calendar-day boundaries and native scores", async () => {
  member("a", now - 70 * day);
  member("b", now - 6 * day);
  member("c", now);
  session("a", "old", now - 30 * day, 100, "visual");
  session(
    "a",
    "early",
    now - 30 * 60_000,
    null,
    "tap-graded",
    "2",
    "rhythm-training",
    "ended-early"
  );
  session("b", "today-1", now - 10 * 60_000, 0);
  session("b", "today-2", now, 40);
  const o = await read("overview");
  expect(o.members).toEqual({
    total: 3,
    new7: 2,
    new30: 2,
    active7: 2,
    active30: 2,
  });
  expect(o.sessions).toEqual({
    total: 4,
    last7: 3,
    last30: 3,
    completed: 3,
    endedEarly: 1,
  });
  expect(o.trend.at(-1)).toEqual({
    day: "2026-11-22",
    sessions: 2,
    members: 1,
  });
  expect(o.trend.at(-2).sessions).toBe(1);
  const rhythm = await read("modules", { module: "rhythm-training" });
  expect(rhythm).toMatchObject({
    sessions: 1,
    users: 1,
    completed: 0,
    endedEarly: 1,
    levels: [{ level: "2", count: 1 }],
    modes: [{ mode: "tap-graded", count: 1 }],
  });
  const d = await read("member", { id: "a" });
  expect(d.member.activeDays).toBe(2);
  expect(d.groups).toHaveLength(2);
  expect(d.groups[0]).toMatchObject({
    bestScore: null,
    latestScore: null,
    level: "2",
    mode: "tap-graded",
  });
  expect((await read("member", { id: "b" })).groups[0]).toMatchObject({
    count: 2,
    bestScore: 40,
    latestScore: 40,
  });
  expect(
    (await read("session", { id: "early", member: "a" })).session.score
  ).toBeNull();
  await expect(
    read("session", { id: "early", member: "b" })
  ).rejects.toMatchObject({ status: 404 });
});
it("paginates on the server and combines member and activity filters", async () => {
  for (let i = 0; i < 27; i++) {
    member("student-" + i, now - i * day, "Học viên " + i);
    session("student-" + i, "shared-id", now - i * day, 75);
  }
  member("instructor", now - day, "Teacher profile", "teacher");
  const first = await read("members"),
    second = await read("members", { page: "2" });
  expect(first.items).toHaveLength(25);
  expect(first.hasMore).toBe(true);
  expect(second.items).toHaveLength(3);
  expect(second.hasMore).toBe(false);
  expect(new Set([...first.items, ...second.items].map(r => r.id)).size).toBe(
    28
  );
  expect(
    (await read("members", { role: "student", activeDays: "7" })).items
  ).toHaveLength(7);
  expect(
    (await read("members", { q: "Học viên 19", role: "student" })).items[0].id
  ).toBe("student-19");
  expect(
    (await read("members", { q: "instructor@example" })).items[0].role
  ).toBe("teacher");
  expect(
    (await read("members", { q: "_", role: "student" })).items
  ).toHaveLength(0);
  expect(
    (await read("members", { from: "2026-11-22", to: "2026-11-22" })).items
  ).toHaveLength(1);
  const sf = {
    member: "student-0",
    module: "pitch-interval",
    level: "1",
    mode: "ear",
    status: "completed",
    from: "2026-11-22",
    to: "2026-11-22",
  };
  expect((await read("sessions", sf)).items).toHaveLength(1);
  expect(
    (await read("sessions", { ...sf, mode: "visual" })).items
  ).toHaveLength(0);
  expect((await read("sessions", { page: "2" })).items).toHaveLength(2);
  await expect(read("sessions", { to: "2026-02-30" })).rejects.toMatchObject({
    status: 400,
  });
});
it("records real system counts and orders audit history newest first", async () => {
  member("a", now - hour);
  sql
    .prepare(
      "INSERT INTO admin_audit(id,actor,action,target,occurred_at,outcome) VALUES('x','a','change-role','b',?,'failure')"
    )
    .run(now);
  expect(await read("system")).toMatchObject({
    members: 1,
    sessions: 0,
    lastAt: now,
  });
  expect((await read("audit")).items[0]).toMatchObject({
    actor: "a",
    target: "b",
    outcome: "failure",
    occurredAt: now,
  });
});
