CREATE TABLE `style_personal` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`head` integer NOT NULL,
	`deleted` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `style_slots` ON `style_personal` (`owner`,`deleted`);--> statement-breakpoint
CREATE TABLE `style_versions` (
	`id` text NOT NULL,
	`rev` integer NOT NULL,
	`origin_id` text,
	`origin_rev` integer,
	`category` text NOT NULL,
	`summary` text NOT NULL,
	`payload` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`id`, `rev`),
	FOREIGN KEY (`id`) REFERENCES `style_personal`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category`) REFERENCES `style_categories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`origin_id`,`origin_rev`) REFERENCES `style_revisions`(`style_id`,`revision`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `style_limits` (
	`owner` text PRIMARY KEY NOT NULL,
	`slots` integer NOT NULL,
	CONSTRAINT "style_limit_nonnegative" CHECK("style_limits"."slots" >= 0)
);
--> statement-breakpoint
CREATE TABLE `style_stars` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
CREATE TABLE `style_submissions` (
	`ticket` text PRIMARY KEY NOT NULL,
	`id` text NOT NULL,
	`rev` integer NOT NULL,
	`submitted` integer NOT NULL,
	`consent` text NOT NULL,
	`decision` text,
	FOREIGN KEY (`id`,`rev`) REFERENCES `style_versions`(`id`,`rev`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_submission_per_revision` ON `style_submissions` (`id`,`rev`);
