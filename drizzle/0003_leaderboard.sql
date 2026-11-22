CREATE TABLE `leaderboard_cache` (
	`cache_key` text PRIMARY KEY NOT NULL,
	`updated_at` integer NOT NULL,
	`payload` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `member_profiles` ADD `leaderboard_opt_in` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `member_profiles` ADD `leaderboard_name` text;--> statement-breakpoint
CREATE INDEX `leaderboard_members` ON `member_profiles` (`leaderboard_opt_in`,`role`,`leaderboard_name`);