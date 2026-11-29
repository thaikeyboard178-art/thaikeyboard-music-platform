import { expect, it } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");

it("adds nullable Scored configuration without changing existing sessions", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  for (const file of [
    "0000_member_foundation.sql",
    "0001_admin_management.sql",
    "0002_scored_sessions.sql",
    "0003_leaderboard.sql",
  ])
    db.exec(
      readFileSync(new URL(`../drizzle/${file}`, import.meta.url), "utf8")
    );
  db.exec(
    "INSERT INTO member_profiles(id,display_name,role,created_at,updated_at) VALUES('member','Member','student',1,1)"
  );
  db.exec(
    "INSERT INTO scored_sessions(id,user_id,exam,level,started_at,deck) VALUES('legacy','member','note-reading',1,2,'[]')"
  );
  db.exec(
    readFileSync(
      new URL(
        "../drizzle/0004_scored_session_configuration.sql",
        import.meta.url
      ),
      "utf8"
    )
  );
  expect(
    db
      .prepare(
        "SELECT id,user_id,deck,configuration FROM scored_sessions WHERE id='legacy'"
      )
      .get()
  ).toEqual({
    id: "legacy",
    user_id: "member",
    deck: "[]",
    configuration: null,
  });
  db.close();
});
