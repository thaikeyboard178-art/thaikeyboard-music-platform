import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  real,
  check,
  index,
  primaryKey,
} from "drizzle-orm/sqlite-core";

export const profiles = sqliteTable(
  "member_profiles",
  {
    id: text("id").primaryKey(),
    displayName: text("display_name").notNull(),
    role: text("role").notNull().default("student"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  t => [check("member_role", sql`${t.role} IN ('student', 'teacher', 'admin')`)]
);

// The complete account-qualified key is also the idempotency boundary for retries.
export const sessions = sqliteTable(
  "practice_sessions",
  {
    userId: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    id: text("id").notNull(),
    module: text("module").notNull(),
    mode: text("mode").notNull(),
    level: text("level"),
    startedAt: integer("started_at").notNull(),
    completedAt: integer("completed_at").notNull(),
    status: text("status").notNull(),
    total: integer("total").notNull(),
    answered: integer("answered"),
    correct: integer("correct"),
    skipped: integer("skipped"),
    score: real("score"),
    scoringVersion: text("scoring_version").notNull(),
    configuration: text("configuration").notNull(),
    details: text("details").notNull(),
  },
  t => [
    primaryKey({ columns: [t.userId, t.id] }),
    index("member_history").on(t.userId, t.completedAt, t.id),
    index("member_skill").on(
      t.userId,
      t.module,
      t.mode,
      t.level,
      t.scoringVersion,
      t.completedAt
    ),
    check("session_chronology", sql`${t.completedAt} >= ${t.startedAt}`),
    check("session_status", sql`${t.status} IN ('completed','ended-early')`),
  ]
);
