import { expect, it } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");

it("adds leaderboard consent additively and preserves existing member rows", () => {
  const sqlite = new DatabaseSync(":memory:");
  try {
    for (const file of ["0000_member_foundation.sql", "0001_admin_management.sql", "0002_scored_sessions.sql"])
      sqlite.exec(readFileSync(new URL("../drizzle/" + file, import.meta.url), "utf8"));
    sqlite.exec(`INSERT INTO member_profiles(id,display_name,role,email,created_at,updated_at)
      VALUES('legacy','Legacy Student','student','private@example.test',1,2)`);
    sqlite.exec(readFileSync(new URL("../drizzle/0003_leaderboard.sql", import.meta.url), "utf8"));
    expect(sqlite.prepare("SELECT id,display_name,email,leaderboard_opt_in,leaderboard_name FROM member_profiles WHERE id='legacy'").get())
      .toEqual({ id: "legacy", display_name: "Legacy Student", email: "private@example.test", leaderboard_opt_in: 0, leaderboard_name: null });
    expect(sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='leaderboard_cache'").get())
      .toEqual({ name: "leaderboard_cache" });
  } finally {
    sqlite.close();
  }
});
