ALTER TABLE `captures` ADD `score` integer;--> statement-breakpoint
ALTER TABLE `captures` ADD `grade` text;--> statement-breakpoint
ALTER TABLE `captures` ADD `pros_json` text;--> statement-breakpoint
ALTER TABLE `captures` ADD `cons_json` text;--> statement-breakpoint
ALTER TABLE `captures` ADD `alternative` text;--> statement-breakpoint
ALTER TABLE `captures` ADD `confidence` text DEFAULT 'high' NOT NULL;--> statement-breakpoint
ALTER TABLE `captures` ADD `portion_multiplier` real DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `captures` ADD `base_calories` real;--> statement-breakpoint
ALTER TABLE `captures` ADD `base_protein_g` real;--> statement-breakpoint
ALTER TABLE `captures` ADD `barcode` text;--> statement-breakpoint
ALTER TABLE `captures` ADD `image_url` text;