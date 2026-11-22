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
    email: text("email"),
    role: text("role").notNull().default("student"),
    leaderboardOptIn: integer("leaderboard_opt_in", { mode: "boolean" }).notNull().default(false),
    leaderboardName: text("leaderboard_name"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  t => [
    check("member_role", sql`${t.role} IN ('student', 'teacher', 'admin')`),
    index("members_created").on(t.createdAt, t.id),
    index("leaderboard_members").on(t.leaderboardOptIn, t.role, t.leaderboardName),
  ]
);

export const dataUpdates = sqliteTable("data_updates", {
  id: text("id").primaryKey().notNull(),
});

export const leaderboardCache = sqliteTable("leaderboard_cache", {
  cacheKey: text("cache_key").primaryKey(),
  updatedAt: integer("updated_at").notNull(),
  payload: text("payload").notNull(),
});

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
    index("activity_completed").on(t.completedAt, t.userId, t.id),
    index("activity_module").on(t.module, t.completedAt),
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

export const adminAudit = sqliteTable(
  "admin_audit",
  {
    id: text("id").primaryKey(),
    actor: text("actor").notNull(),
    action: text("action").notNull(),
    target: text("target"),
    occurredAt: integer("occurred_at").notNull(),
    outcome: text("outcome").notNull(),
    beforeRole: text("before_role"),
    afterRole: text("after_role"),
  },
  t => [
    index("audit_chronology").on(t.occurredAt, t.id),
    check("audit_outcome", sql`${t.outcome} IN ('success', 'failure')`),
  ]
);

export const scoredSessions = sqliteTable(
  "scored_sessions",
  {
    id: text("id").notNull().primaryKey(),
    userId: text("user_id").references(() => profiles.id),
    exam: text("exam").notNull(),
    level: integer("level").notNull(),
    startedAt: integer("started_at").notNull(),
    deck: text("deck").notNull(),
    answers: text("answers").notNull().default("[]"),
    revision: integer("revision").notNull().default(0),
    finalizedAt: integer("finalized_at"),
    settlement: text("settlement"),
  },
  t => [
    check("scored_level", sql`${t.level} BETWEEN 1 AND 6`),
    index("scored_by_member").on(t.userId, t.finalizedAt),
  ]
);
