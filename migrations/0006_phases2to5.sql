CREATE TABLE `checkins` (
	`event_id` text NOT NULL,
	`user_id` text NOT NULL,
	`status` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	PRIMARY KEY(`event_id`, `user_id`),
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `group_waitlist` (
	`user_id` text PRIMARY KEY NOT NULL,
	`community_id` text,
	`city` text NOT NULL,
	`interests` text DEFAULT '[]' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`notified_at` text,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`community_id`) REFERENCES `communities`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `icebreaker_answers` (
	`icebreaker_id` text NOT NULL,
	`user_id` text NOT NULL,
	`body` text,
	`option_index` integer,
	`hearts` text DEFAULT '[]' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	PRIMARY KEY(`icebreaker_id`, `user_id`),
	FOREIGN KEY (`icebreaker_id`) REFERENCES `icebreakers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "icebreaker_answer_len" CHECK("icebreaker_answers"."body" is null or length("icebreaker_answers"."body") <= 280)
);
--> statement-breakpoint
CREATE TABLE `icebreakers` (
	`id` text PRIMARY KEY NOT NULL,
	`community_id` text NOT NULL,
	`day` text NOT NULL,
	`prompt` text NOT NULL,
	`kind` text DEFAULT 'text' NOT NULL,
	`options` text DEFAULT '[]' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`community_id`) REFERENCES `communities`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `icebreakers_one_per_day` ON `icebreakers` (`community_id`,`day`);--> statement-breakpoint
CREATE TABLE `invite_links` (
	`code` text PRIMARY KEY NOT NULL,
	`community_id` text NOT NULL,
	`created_by` text,
	`uses` integer DEFAULT 0 NOT NULL,
	`max_uses` integer DEFAULT 20 NOT NULL,
	`expires_at` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`community_id`) REFERENCES `communities`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `invite_links_community_idx` ON `invite_links` (`community_id`);--> statement-breakpoint
CREATE TABLE `meetup_feedback` (
	`event_id` text NOT NULL,
	`user_id` text NOT NULL,
	`rating` integer NOT NULL,
	`uncomfortable` integer DEFAULT false NOT NULL,
	`note` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	PRIMARY KEY(`event_id`, `user_id`),
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "meetup_feedback_rating" CHECK("meetup_feedback"."rating" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE `message_feedback` (
	`message_id` integer NOT NULL,
	`user_id` text NOT NULL,
	`community_id` text NOT NULL,
	`helpful` integer NOT NULL,
	`reason` text,
	`note` text,
	`prompt_version` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	PRIMARY KEY(`message_id`, `user_id`),
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`community_id`) REFERENCES `communities`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `message_feedback_created_idx` ON `message_feedback` (`created_at`);--> statement-breakpoint
CREATE TABLE `notification_prefs` (
	`user_id` text PRIMARY KEY NOT NULL,
	`email_confirmed` integer DEFAULT true NOT NULL,
	`email_day_before` integer DEFAULT true NOT NULL,
	`email_2h` integer DEFAULT true NOT NULL,
	`email_changes` integer DEFAULT true NOT NULL,
	`digest_weekly` integer DEFAULT false NOT NULL,
	`unsub_token` text NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `notification_prefs_unsub_token_unique` ON `notification_prefs` (`unsub_token`);--> statement-breakpoint
CREATE TABLE `plan_responses` (
	`suggestion_id` text NOT NULL,
	`user_id` text NOT NULL,
	`response` text NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	PRIMARY KEY(`suggestion_id`, `user_id`),
	FOREIGN KEY (`suggestion_id`) REFERENCES `plan_suggestions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `plan_suggestions` (
	`id` text PRIMARY KEY NOT NULL,
	`community_id` text NOT NULL,
	`week_start` text NOT NULL,
	`title` text NOT NULL,
	`detail` text,
	`day_label` text,
	`source` text DEFAULT 'planner' NOT NULL,
	`source_message_id` integer,
	`status` text DEFAULT 'open' NOT NULL,
	`event_id` text,
	`created_by` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`community_id`) REFERENCES `communities`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `plan_suggestions_community_idx` ON `plan_suggestions` (`community_id`,`week_start`);--> statement-breakpoint
CREATE TABLE `trip_plans` (
	`event_id` text NOT NULL,
	`user_id` text NOT NULL,
	`mode` text NOT NULL,
	`leave_at` text NOT NULL,
	`with_user_id` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	PRIMARY KEY(`event_id`, `user_id`),
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `weekly_wraps` (
	`id` text PRIMARY KEY NOT NULL,
	`community_id` text NOT NULL,
	`week_start` text NOT NULL,
	`data` text DEFAULT '{}' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`community_id`) REFERENCES `communities`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `weekly_wraps_unique` ON `weekly_wraps` (`community_id`,`week_start`);--> statement-breakpoint
ALTER TABLE `communities` ADD `status` text DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE `communities` ADD `threshold` integer DEFAULT 4 NOT NULL;--> statement-breakpoint
ALTER TABLE `communities` ADD `energy` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `communities` ADD `energy_label` text;--> statement-breakpoint
ALTER TABLE `events` ADD `ics_sequence` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `events` ADD `checkin_code` text;