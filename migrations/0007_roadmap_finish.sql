ALTER TABLE `icebreaker_answers` ADD `photo_id` text;--> statement-breakpoint
ALTER TABLE `icebreakers` ADD `posted_at` text;--> statement-breakpoint
ALTER TABLE `memberships` ADD `mute_icebreakers` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `plan_suggestions` ADD `publish_at` text;--> statement-breakpoint
UPDATE `icebreakers` SET `posted_at` = `created_at`;
