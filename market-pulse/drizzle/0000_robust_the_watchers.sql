CREATE TABLE `catalyst_alerts` (
	`id` text PRIMARY KEY NOT NULL,
	`symbol` text NOT NULL,
	`change_pct` real NOT NULL,
	`price` real NOT NULL,
	`headline` text NOT NULL,
	`thesis_impact` text DEFAULT 'watch' NOT NULL,
	`acknowledged` integer DEFAULT 0 NOT NULL,
	`triggered_at` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `catalyst_alerts_symbol_triggered_idx` ON `catalyst_alerts` (`symbol`,`triggered_at`);--> statement-breakpoint
CREATE INDEX `catalyst_alerts_acked_idx` ON `catalyst_alerts` (`acknowledged`);--> statement-breakpoint
CREATE TABLE `watchlist_items` (
	`id` text PRIMARY KEY NOT NULL,
	`symbol` text NOT NULL,
	`name` text NOT NULL,
	`asset_type` text DEFAULT 'stock' NOT NULL,
	`shares` real DEFAULT 0 NOT NULL,
	`avg_cost` real DEFAULT 0 NOT NULL,
	`thesis` text DEFAULT '' NOT NULL,
	`thesis_status` text DEFAULT 'intact' NOT NULL,
	`alert_threshold_pct` real DEFAULT 3 NOT NULL,
	`price` real,
	`prev_close` real,
	`change_pct` real,
	`market_state` text,
	`catalyst_summary` text,
	`quote_updated_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `watchlist_items_symbol_unique` ON `watchlist_items` (`symbol`);