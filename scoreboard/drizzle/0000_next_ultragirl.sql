CREATE TABLE `cache_game_detail` (
	`game_id` text PRIMARY KEY NOT NULL,
	`status_detail` text,
	`last_play` text,
	`team_stats_json` text,
	`fetched_at` integer NOT NULL,
	FOREIGN KEY (`game_id`) REFERENCES `cache_games`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `cache_games` (
	`id` text PRIMARY KEY NOT NULL,
	`league` text NOT NULL,
	`date` text NOT NULL,
	`status` text NOT NULL,
	`period` text,
	`clock` text,
	`home_team_id` text NOT NULL,
	`away_team_id` text NOT NULL,
	`home_score` integer DEFAULT 0 NOT NULL,
	`away_score` integer DEFAULT 0 NOT NULL,
	`start_time` text NOT NULL,
	`venue` text,
	`fetched_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cache_teams` (
	`id` text PRIMARY KEY NOT NULL,
	`league` text NOT NULL,
	`name` text NOT NULL,
	`abbreviation` text NOT NULL,
	`short_name` text NOT NULL,
	`logo_url` text,
	`primary_color` text,
	`secondary_color` text,
	`record` text,
	`fetched_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `followed_teams` (
	`team_id` text PRIMARY KEY NOT NULL,
	`followed_at` integer NOT NULL,
	FOREIGN KEY (`team_id`) REFERENCES `cache_teams`(`id`) ON UPDATE no action ON DELETE no action
);
