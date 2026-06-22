CREATE TABLE `cache_panes` (
	`pane_key` text PRIMARY KEY NOT NULL,
	`session_name` text NOT NULL,
	`pane_id` text NOT NULL,
	`tab_id` text,
	`tab_name` text,
	`command` text,
	`terminal_command` text,
	`pane_title` text,
	`cwd` text,
	`is_focused` integer DEFAULT 0 NOT NULL,
	`is_floating` integer DEFAULT 0 NOT NULL,
	`exited` integer DEFAULT 0 NOT NULL,
	`exit_status` integer,
	`viewport_text` text,
	`viewport_hash` text,
	`last_changed_at` integer NOT NULL,
	`output_rate_per_min` integer DEFAULT 0 NOT NULL,
	`tail_line` text,
	`first_seen_at` integer NOT NULL,
	`polled_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `cache_panes_session_idx` ON `cache_panes` (`session_name`);--> statement-breakpoint
CREATE INDEX `cache_panes_last_changed_idx` ON `cache_panes` (`last_changed_at`);