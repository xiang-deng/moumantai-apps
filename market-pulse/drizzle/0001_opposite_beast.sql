CREATE TABLE `macro_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`label` text NOT NULL,
	`value_text` text NOT NULL,
	`change_pct` real,
	`direction` text DEFAULT 'flat' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `macro_snapshots_key_unique` ON `macro_snapshots` (`key`);--> statement-breakpoint
ALTER TABLE `watchlist_items` ADD `sparkline` text;--> statement-breakpoint
ALTER TABLE `watchlist_items` ADD `day_low` real;--> statement-breakpoint
ALTER TABLE `watchlist_items` ADD `day_high` real;--> statement-breakpoint
ALTER TABLE `watchlist_items` ADD `week52_low` real;--> statement-breakpoint
ALTER TABLE `watchlist_items` ADD `week52_high` real;--> statement-breakpoint
ALTER TABLE `watchlist_items` ADD `volume` real;--> statement-breakpoint
ALTER TABLE `watchlist_items` ADD `avg_volume` real;--> statement-breakpoint
ALTER TABLE `watchlist_items` ADD `ext_price` real;--> statement-breakpoint
ALTER TABLE `watchlist_items` ADD `ext_change_pct` real;--> statement-breakpoint
ALTER TABLE `watchlist_items` ADD `ext_label` text;--> statement-breakpoint
ALTER TABLE `watchlist_items` ADD `catalyst_bullets_json` text;--> statement-breakpoint
ALTER TABLE `watchlist_items` ADD `next_earnings_date` text;