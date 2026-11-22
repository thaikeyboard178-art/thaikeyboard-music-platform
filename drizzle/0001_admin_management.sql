CREATE TABLE `admin_audit` (
	`id` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`target` text,
	`occurred_at` integer NOT NULL,
	`outcome` text NOT NULL,
	`before_role` text,
	`after_role` text,
	CONSTRAINT "audit_outcome" CHECK("admin_audit"."outcome" IN ('success', 'failure'))
);
--> statement-breakpoint
CREATE INDEX `audit_chronology` ON `admin_audit` (`occurred_at`,`id`);--> statement-breakpoint
ALTER TABLE `member_profiles` ADD `email` text;--> statement-breakpoint
CREATE INDEX `members_created` ON `member_profiles` (`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `activity_completed` ON `practice_sessions` (`completed_at`,`user_id`,`id`);--> statement-breakpoint
CREATE INDEX `activity_module` ON `practice_sessions` (`module`,`completed_at`);