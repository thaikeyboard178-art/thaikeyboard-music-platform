-- Module 5 (Arranger Studio) — Style Library, R04. Adds only the style_* tables; no existing table is altered.
-- drizzle-kit also proposed `ALTER TABLE scored_sessions DROP COLUMN configuration` because db/schema.ts has drifted from migration 0004.
-- That change belongs to another module, would destroy data, and is intentionally NOT part of this migration.
CREATE TABLE `style_audit` (
	`id` text PRIMARY KEY NOT NULL,
	`occurred_at` integer NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`style_id` text,
	`revision` integer,
	`outcome` text NOT NULL,
	`detail_json` text NOT NULL,
	CONSTRAINT "style_audit_outcome" CHECK("style_audit"."outcome" IN ('success', 'conflict', 'rejected'))
);
--> statement-breakpoint
CREATE INDEX `style_audit_chronology` ON `style_audit` (`occurred_at`,`id`);--> statement-breakpoint
CREATE INDEX `style_audit_style` ON `style_audit` (`style_id`,`revision`);--> statement-breakpoint
CREATE TABLE `style_catalog_meta` (
	`singleton` integer PRIMARY KEY NOT NULL,
	`catalog_version` integer NOT NULL,
	`categories_version` integer NOT NULL,
	`schema_version` integer NOT NULL,
	CONSTRAINT "style_meta_singleton" CHECK("style_catalog_meta"."singleton" = 1)
);
--> statement-breakpoint
CREATE TABLE `style_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`description` text,
	`sort_order` integer NOT NULL,
	`archived` integer DEFAULT 0 NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "style_category_archived" CHECK("style_categories"."archived" IN (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `style_categories_name_key` ON `style_categories` (`name_key`);--> statement-breakpoint
CREATE INDEX `style_categories_order` ON `style_categories` (`sort_order`,`id`);--> statement-breakpoint
CREATE TABLE `style_guard` (
	`reason` text NOT NULL,
	CONSTRAINT "precondition_failed" CHECK(0)
);
--> statement-breakpoint
CREATE TABLE `styles` (
	`id` text PRIMARY KEY NOT NULL,
	`version` integer NOT NULL,
	`latest_revision` integer NOT NULL,
	`published_revision` integer,
	`ever_published` integer DEFAULT 0 NOT NULL,
	`derived_style_id` text,
	`derived_revision` integer,
	`created_at` integer NOT NULL,
	`created_by` text NOT NULL,
	`updated_at` integer NOT NULL,
	`updated_by` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `styles_published` ON `styles` (`published_revision`);--> statement-breakpoint
CREATE TABLE `style_revisions` (
	`style_id` text NOT NULL,
	`revision` integer NOT NULL,
	`state` text NOT NULL,
	`category_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`tags_json` text NOT NULL,
	`tempo_bpm` integer NOT NULL,
	`meter_numerator` integer NOT NULL,
	`meter_denominator` integer NOT NULL,
	`schema_version` integer NOT NULL,
	`rights_basis` text,
	`rights_confirmed` integer NOT NULL,
	`warning_count` integer NOT NULL,
	`sections_json` text NOT NULL,
	`source_kind` text NOT NULL,
	`source_sha256` text,
	`document_bytes` integer NOT NULL,
	`document_gzip_bytes` integer NOT NULL,
	`document_gzip_b64` text NOT NULL,
	`content_hash` text,
	`created_at` integer NOT NULL,
	`created_by` text NOT NULL,
	`updated_at` integer NOT NULL,
	`updated_by` text NOT NULL,
	`published_at` integer,
	`published_by` text,
	`withdrawn_at` integer,
	`withdrawn_by` text,
	`revoked_at` integer,
	`revoked_by` text,
	`revoke_reason` text,
	PRIMARY KEY(`style_id`, `revision`),
	FOREIGN KEY (`style_id`) REFERENCES `styles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `style_categories`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "style_revision_state" CHECK("style_revisions"."state" IN ('draft', 'published', 'superseded', 'withdrawn', 'revoked')),
	CONSTRAINT "style_revision_hash" CHECK("style_revisions"."state" = 'draft' OR "style_revisions"."content_hash" IS NOT NULL),
	CONSTRAINT "style_revision_reason" CHECK("style_revisions"."state" <> 'revoked' OR "style_revisions"."revoke_reason" IS NOT NULL),
	CONSTRAINT "style_revision_row_size" CHECK(length("style_revisions"."document_gzip_b64") <= 1500000)
);
--> statement-breakpoint
CREATE INDEX `style_revisions_state` ON `style_revisions` (`state`,`style_id`);--> statement-breakpoint
CREATE INDEX `style_revisions_category` ON `style_revisions` (`category_id`);--> statement-breakpoint
CREATE TABLE `style_sound_refs` (
	`style_id` text NOT NULL,
	`revision` integer NOT NULL,
	`instrument_id` text NOT NULL,
	`instrument_revision` text NOT NULL,
	`pack_id` text NOT NULL,
	`pack_revision` text NOT NULL,
	`track_ids_json` text NOT NULL,
	PRIMARY KEY(`style_id`, `revision`, `instrument_id`),
	FOREIGN KEY (`style_id`,`revision`) REFERENCES `style_revisions`(`style_id`,`revision`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `style_sound_refs_instrument` ON `style_sound_refs` (`instrument_id`,`instrument_revision`);
--> statement-breakpoint
INSERT INTO `style_catalog_meta` (`singleton`, `catalog_version`, `categories_version`, `schema_version`) VALUES (1, 1, 1, 1);
--> statement-breakpoint
INSERT INTO `style_categories` (`id`, `name`, `name_key`, `description`, `sort_order`, `archived`, `version`, `created_at`, `updated_at`) VALUES
	('cat_pop', 'Pop', 'pop', NULL, 0, 0, 1, CAST(strftime('%s','now') AS INTEGER) * 1000, CAST(strftime('%s','now') AS INTEGER) * 1000),
	('cat_ballad', 'Ballad', 'ballad', NULL, 1, 0, 1, CAST(strftime('%s','now') AS INTEGER) * 1000, CAST(strftime('%s','now') AS INTEGER) * 1000),
	('cat_rock', 'Rock', 'rock', NULL, 2, 0, 1, CAST(strftime('%s','now') AS INTEGER) * 1000, CAST(strftime('%s','now') AS INTEGER) * 1000),
	('cat_latin', 'Latin', 'latin', NULL, 3, 0, 1, CAST(strftime('%s','now') AS INTEGER) * 1000, CAST(strftime('%s','now') AS INTEGER) * 1000),
	('cat_jazz', 'Jazz', 'jazz', NULL, 4, 0, 1, CAST(strftime('%s','now') AS INTEGER) * 1000, CAST(strftime('%s','now') AS INTEGER) * 1000),
	('cat_dance', 'Dance', 'dance', NULL, 5, 0, 1, CAST(strftime('%s','now') AS INTEGER) * 1000, CAST(strftime('%s','now') AS INTEGER) * 1000),
	('cat_country', 'Country', 'country', NULL, 6, 0, 1, CAST(strftime('%s','now') AS INTEGER) * 1000, CAST(strftime('%s','now') AS INTEGER) * 1000),
	('cat_waltz', 'Waltz', 'waltz', NULL, 7, 0, 1, CAST(strftime('%s','now') AS INTEGER) * 1000, CAST(strftime('%s','now') AS INTEGER) * 1000),
	('cat_traditional', 'Traditional', 'traditional', NULL, 8, 0, 1, CAST(strftime('%s','now') AS INTEGER) * 1000, CAST(strftime('%s','now') AS INTEGER) * 1000);

--> statement-breakpoint
-- A revision that has left Draft never changes its content. Only its state, audit timestamps and (for withdrawn/revoked) the matching fields move.
CREATE TRIGGER `style_revision_frozen` BEFORE UPDATE ON `style_revisions`
WHEN OLD.`state` <> 'draft' AND (
		NEW.`style_id` IS NOT OLD.`style_id` OR
		NEW.`revision` IS NOT OLD.`revision` OR
		NEW.`category_id` IS NOT OLD.`category_id` OR
		NEW.`name` IS NOT OLD.`name` OR
		NEW.`description` IS NOT OLD.`description` OR
		NEW.`tags_json` IS NOT OLD.`tags_json` OR
		NEW.`tempo_bpm` IS NOT OLD.`tempo_bpm` OR
		NEW.`meter_numerator` IS NOT OLD.`meter_numerator` OR
		NEW.`meter_denominator` IS NOT OLD.`meter_denominator` OR
		NEW.`schema_version` IS NOT OLD.`schema_version` OR
		NEW.`rights_basis` IS NOT OLD.`rights_basis` OR
		NEW.`rights_confirmed` IS NOT OLD.`rights_confirmed` OR
		NEW.`warning_count` IS NOT OLD.`warning_count` OR
		NEW.`source_kind` IS NOT OLD.`source_kind` OR
		NEW.`source_sha256` IS NOT OLD.`source_sha256` OR
		NEW.`document_bytes` IS NOT OLD.`document_bytes` OR
		NEW.`document_gzip_bytes` IS NOT OLD.`document_gzip_bytes` OR
		NEW.`document_gzip_b64` IS NOT OLD.`document_gzip_b64` OR
		NEW.`content_hash` IS NOT OLD.`content_hash` OR
		NEW.`created_at` IS NOT OLD.`created_at` OR
		NEW.`created_by` IS NOT OLD.`created_by`)
BEGIN SELECT RAISE(ABORT, 'style_revision_frozen'); END;
--> statement-breakpoint
CREATE TRIGGER `style_revision_state_machine` BEFORE UPDATE OF `state` ON `style_revisions`
WHEN NEW.`state` <> OLD.`state` AND NOT (
		(OLD.`state` = 'draft' AND NEW.`state` = 'published') OR
		(OLD.`state` = 'published' AND NEW.`state` IN ('superseded', 'withdrawn', 'revoked')) OR
		(OLD.`state` = 'superseded' AND NEW.`state` = 'revoked') OR
		(OLD.`state` = 'withdrawn' AND NEW.`state` IN ('published', 'revoked')))
BEGIN SELECT RAISE(ABORT, 'style_revision_state_machine'); END;
--> statement-breakpoint
-- Hard Revoke is final: a revoked revision is never edited, republished or served again.
CREATE TRIGGER `style_revision_revoked_final` BEFORE UPDATE ON `style_revisions`
WHEN OLD.`state` = 'revoked'
BEGIN SELECT RAISE(ABORT, 'style_revision_revoked_final'); END;
--> statement-breakpoint
CREATE TRIGGER `style_revision_no_delete` BEFORE DELETE ON `style_revisions`
WHEN OLD.`state` <> 'draft'
BEGIN SELECT RAISE(ABORT, 'style_revision_no_delete'); END;
--> statement-breakpoint
CREATE TRIGGER `style_no_delete` BEFORE DELETE ON `styles`
WHEN EXISTS (SELECT 1 FROM `style_revisions` WHERE `style_id` = OLD.`id` AND `state` <> 'draft')
BEGIN SELECT RAISE(ABORT, 'style_no_delete'); END;
--> statement-breakpoint
-- The pointer that members follow always names a published revision of the same Style.
CREATE TRIGGER `style_pointer_valid` BEFORE UPDATE OF `published_revision` ON `styles`
WHEN NEW.`published_revision` IS NOT NULL AND NOT EXISTS (
		SELECT 1 FROM `style_revisions` WHERE `style_id` = NEW.`id` AND `revision` = NEW.`published_revision` AND `state` = 'published')
BEGIN SELECT RAISE(ABORT, 'style_pointer_valid'); END;
--> statement-breakpoint
CREATE TRIGGER `style_audit_no_update` BEFORE UPDATE ON `style_audit` BEGIN SELECT RAISE(ABORT, 'style_audit_append_only'); END;
--> statement-breakpoint
CREATE TRIGGER `style_audit_no_delete` BEFORE DELETE ON `style_audit` BEGIN SELECT RAISE(ABORT, 'style_audit_append_only'); END;
