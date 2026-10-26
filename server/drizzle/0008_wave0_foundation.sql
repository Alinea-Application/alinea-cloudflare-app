ALTER TABLE `project_invites` ADD COLUMN `token` text DEFAULT '';
ALTER TABLE `project_invites` ADD COLUMN `expires_at` integer;

ALTER TABLE `tasks` ADD COLUMN `category` text DEFAULT 'UI/UX';
ALTER TABLE `tasks` ADD COLUMN `priority` text DEFAULT 'Medium';
ALTER TABLE `tasks` ADD COLUMN `impact` integer DEFAULT 3;
ALTER TABLE `tasks` ADD COLUMN `effort` integer DEFAULT 3;
ALTER TABLE `tasks` ADD COLUMN `user_story` text;
ALTER TABLE `tasks` ADD COLUMN `tags` text;
ALTER TABLE `tasks` ADD COLUMN `updated_at` integer;

CREATE TABLE `workspace_ai_usage` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`date` text NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
