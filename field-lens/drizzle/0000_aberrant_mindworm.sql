CREATE TABLE `captures` (
	`id` text PRIMARY KEY NOT NULL,
	`mode` text NOT NULL,
	`title` text NOT NULL,
	`verdict` text NOT NULL,
	`details` text NOT NULL,
	`extracted_json` text,
	`target_app` text DEFAULT 'none' NOT NULL,
	`action_label` text,
	`routed` integer DEFAULT 0 NOT NULL,
	`routed_at` text,
	`pinned` integer DEFAULT 0 NOT NULL,
	`tags` text DEFAULT '' NOT NULL,
	`captured_at` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `decision_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`category` text NOT NULL,
	`label` text NOT NULL,
	`rule_text` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
