CREATE TABLE `agent_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`session_key` text NOT NULL,
	`provider` text NOT NULL,
	`repo_name` text NOT NULL,
	`cwd` text DEFAULT '' NOT NULL,
	`branch` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'idle' NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`last_tool` text DEFAULT '' NOT NULL,
	`last_activity_at` text NOT NULL,
	`recent_steps_json` text,
	`turns_json` text,
	`last_assistant_note` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `agent_sessions_session_key_unique` ON `agent_sessions` (`session_key`);--> statement-breakpoint
CREATE INDEX `agent_sessions_status_idx` ON `agent_sessions` (`status`);--> statement-breakpoint
CREATE INDEX `agent_sessions_activity_idx` ON `agent_sessions` (`last_activity_at`);--> statement-breakpoint
CREATE TABLE `pending_interactions` (
	`id` text PRIMARY KEY NOT NULL,
	`interaction_key` text NOT NULL,
	`session_key` text NOT NULL,
	`provider` text NOT NULL,
	`repo_name` text NOT NULL,
	`kind` text DEFAULT 'approval' NOT NULL,
	`title` text DEFAULT 'Action' NOT NULL,
	`prompt` text NOT NULL,
	`options_json` text,
	`call_id` text,
	`question_id` text,
	`tool_name` text DEFAULT '' NOT NULL,
	`risk_level` text DEFAULT 'medium' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`response_text` text DEFAULT '' NOT NULL,
	`ipc_file` text,
	`decided_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pending_interactions_interaction_key_unique` ON `pending_interactions` (`interaction_key`);--> statement-breakpoint
CREATE INDEX `pending_interactions_status_idx` ON `pending_interactions` (`status`);--> statement-breakpoint
CREATE INDEX `pending_interactions_session_idx` ON `pending_interactions` (`session_key`);