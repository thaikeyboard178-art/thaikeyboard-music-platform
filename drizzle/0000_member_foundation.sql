CREATE TABLE `member_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`display_name` text NOT NULL,
	`role` text DEFAULT 'student' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "member_role" CHECK("member_profiles"."role" IN ('student', 'teacher', 'admin'))
);
--> statement-breakpoint
CREATE TABLE `practice_sessions` (
	`user_id` text NOT NULL,
	`id` text NOT NULL,
	`module` text NOT NULL,
	`mode` text NOT NULL,
	`level` text,
	`started_at` integer NOT NULL,
	`completed_at` integer NOT NULL,
	`status` text NOT NULL,
	`total` integer NOT NULL,
	`answered` integer,
	`correct` integer,
	`skipped` integer,
	`score` real,
	`scoring_version` text NOT NULL,
	`configuration` text NOT NULL,
	`details` text NOT NULL,
	PRIMARY KEY(`user_id`, `id`),
	FOREIGN KEY (`user_id`) REFERENCES `member_profiles`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "session_chronology" CHECK("practice_sessions"."completed_at" >= "practice_sessions"."started_at"),
	CONSTRAINT "session_status" CHECK("practice_sessions"."status" IN ('completed','ended-early'))
);
--> statement-breakpoint
CREATE INDEX `member_history` ON `practice_sessions` (`user_id`,`completed_at`,`id`);--> statement-breakpoint
CREATE INDEX `member_skill` ON `practice_sessions` (`user_id`,`module`,`mode`,`level`,`scoring_version`,`completed_at`);