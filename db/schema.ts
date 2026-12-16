import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  real,
  check,
  index,
  primaryKey,
  foreignKey,
  uniqueIndex,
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

// ---- Module 5 — Arranger Studio: Style Library (R04) ------------------------------------------------------------
// A published revision is immutable. The migration adds triggers that refuse to change its content or delete it; the Worker enforces the same rules.
// `style_guard` never holds a row: inserting into it aborts the surrounding batch, which is how a precondition is made atomic (see style-library/server).

export const styleCatalogMeta = sqliteTable(
  "style_catalog_meta",
  {
    singleton: integer("singleton").primaryKey(),
    // Increments with every change a member can see (publish, unpublish, revoke, category change). It is the ETag of the member catalog.
    catalogVersion: integer("catalog_version").notNull(),
    categoriesVersion: integer("categories_version").notNull(),
    schemaVersion: integer("schema_version").notNull(),
  },
  t => [check("style_meta_singleton", sql`${t.singleton} = 1`)]
);

export const styleCategories = sqliteTable(
  "style_categories",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    description: text("description"),
    sortOrder: integer("sort_order").notNull(),
    archived: integer("archived").notNull().default(0),
    version: integer("version").notNull().default(1),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  t => [
    uniqueIndex("style_categories_name_key").on(t.nameKey),
    index("style_categories_order").on(t.sortOrder, t.id),
    check("style_category_archived", sql`${t.archived} IN (0, 1)`),
  ]
);

export const styleRecords = sqliteTable(
  "styles",
  {
    id: text("id").primaryKey(),
    // Concurrency token of the whole Style: every write increments it.
    version: integer("version").notNull(),
    latestRevision: integer("latest_revision").notNull(),
    publishedRevision: integer("published_revision"),
    everPublished: integer("ever_published").notNull().default(0),
    derivedStyleId: text("derived_style_id"),
    derivedRevision: integer("derived_revision"),
    createdAt: integer("created_at").notNull(),
    createdBy: text("created_by").notNull(),
    updatedAt: integer("updated_at").notNull(),
    updatedBy: text("updated_by").notNull(),
  },
  t => [index("styles_published").on(t.publishedRevision)]
);

export const styleRevisions = sqliteTable(
  "style_revisions",
  {
    styleId: text("style_id").notNull().references(() => styleRecords.id),
    revision: integer("revision").notNull(),
    state: text("state").notNull(),
    // The category belongs to the revision: a Draft can move to another category without changing what members see.
    categoryId: text("category_id").notNull().references(() => styleCategories.id),
    name: text("name").notNull(),
    description: text("description").notNull(),
    tagsJson: text("tags_json").notNull(),
    tempoBpm: integer("tempo_bpm").notNull(),
    meterNumerator: integer("meter_numerator").notNull(),
    meterDenominator: integer("meter_denominator").notNull(),
    schemaVersion: integer("schema_version").notNull(),
    rightsBasis: text("rights_basis"),
    rightsConfirmed: integer("rights_confirmed").notNull(),
    warningCount: integer("warning_count").notNull(),
    /** Section ids that hold data, in playing order (JSON array). Lets the admin history list them without opening every document. */
    sectionsJson: text("sections_json").notNull(),
    sourceKind: text("source_kind").notNull(),
    sourceSha256: text("source_sha256"),
    // The document is canonical JSON, gzip-compressed and base64-encoded. `document_bytes` is the size before compression.
    documentBytes: integer("document_bytes").notNull(),
    documentGzipBytes: integer("document_gzip_bytes").notNull(),
    documentGzipB64: text("document_gzip_b64").notNull(),
    contentHash: text("content_hash"),
    createdAt: integer("created_at").notNull(),
    createdBy: text("created_by").notNull(),
    updatedAt: integer("updated_at").notNull(),
    updatedBy: text("updated_by").notNull(),
    publishedAt: integer("published_at"),
    publishedBy: text("published_by"),
    withdrawnAt: integer("withdrawn_at"),
    withdrawnBy: text("withdrawn_by"),
    revokedAt: integer("revoked_at"),
    revokedBy: text("revoked_by"),
    revokeReason: text("revoke_reason"),
  },
  t => [
    primaryKey({ columns: [t.styleId, t.revision] }),
    index("style_revisions_state").on(t.state, t.styleId),
    index("style_revisions_category").on(t.categoryId),
    check("style_revision_state", sql`${t.state} IN ('draft', 'published', 'superseded', 'withdrawn', 'revoked')`),
    check("style_revision_hash", sql`${t.state} = 'draft' OR ${t.contentHash} IS NOT NULL`),
    check("style_revision_reason", sql`${t.state} <> 'revoked' OR ${t.revokeReason} IS NOT NULL`),
    check("style_revision_row_size", sql`length(${t.documentGzipB64}) <= 1500000`),
  ]
);

export const styleSoundRefs = sqliteTable(
  "style_sound_refs",
  {
    styleId: text("style_id").notNull(),
    revision: integer("revision").notNull(),
    instrumentId: text("instrument_id").notNull(),
    instrumentRevision: text("instrument_revision").notNull(),
    packId: text("pack_id").notNull(),
    packRevision: text("pack_revision").notNull(),
    trackIdsJson: text("track_ids_json").notNull(),
  },
  t => [
    primaryKey({ columns: [t.styleId, t.revision, t.instrumentId] }),
    foreignKey({ columns: [t.styleId, t.revision], foreignColumns: [styleRevisions.styleId, styleRevisions.revision] }),
    index("style_sound_refs_instrument").on(t.instrumentId, t.instrumentRevision),
  ]
);

export const styleAudit = sqliteTable(
  "style_audit",
  {
    id: text("id").primaryKey(),
    occurredAt: integer("occurred_at").notNull(),
    actor: text("actor").notNull(),
    action: text("action").notNull(),
    styleId: text("style_id"),
    revision: integer("revision"),
    outcome: text("outcome").notNull(),
    detailJson: text("detail_json").notNull(),
  },
  t => [
    index("style_audit_chronology").on(t.occurredAt, t.id),
    index("style_audit_style").on(t.styleId, t.revision),
    check("style_audit_outcome", sql`${t.outcome} IN ('success', 'conflict', 'rejected')`),
  ]
);

export const styleGuard = sqliteTable(
  "style_guard",
  { reason: text("reason").notNull() },
  () => [check("precondition_failed", sql`0`)]
);

// Module 5 R20. Revisions are append-only. Deleting a head releases a slot.
export const styleLimits = sqliteTable("style_limits", {
  owner: text("owner").primaryKey(), slots: integer("slots").notNull(),
}, t => [check("style_limit_nonnegative", sql`${t.slots} >= 0`)]);

export const personalStyles = sqliteTable("style_personal", {
  id: text("id").primaryKey(), owner: text("owner").notNull(),
  head: integer("head").notNull(), deleted: integer("deleted").notNull().default(0),
}, t => [index("style_slots").on(t.owner, t.deleted)]);

export const personalVersions = sqliteTable("style_versions", {
  id: text("id").notNull().references(() => personalStyles.id), rev: integer("rev").notNull(),
  originId: text("origin_id"), originRev: integer("origin_rev"),
  category: text("category").notNull().references(() => styleCategories.id),
  summary: text("summary").notNull(), payload: text("payload").notNull(), created: integer("created").notNull(),
}, t => [primaryKey({columns:[t.id,t.rev]}),
  foreignKey({columns:[t.originId,t.originRev],foreignColumns:[styleRevisions.styleId,styleRevisions.revision]})]);

export const styleStars = sqliteTable("style_stars", {
  owner: text("owner").notNull(), id: text("id").notNull(),
}, t => [primaryKey({columns:[t.owner,t.id]})]);

export const styleSubmissions = sqliteTable("style_submissions", {
  ticket: text("ticket").primaryKey(), id: text("id").notNull(), rev: integer("rev").notNull(),
  submitted: integer("submitted").notNull(), consent: text("consent").notNull(), decision: text("decision"),
}, t => [uniqueIndex("one_submission_per_revision").on(t.id,t.rev),
  foreignKey({columns:[t.id,t.rev],foreignColumns:[personalVersions.id,personalVersions.rev]})]);
