CREATE TABLE `sprints` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`start_date` integer,
	`end_date` integer,
	`created_at` integer DEFAULT (strftime('%s', 'now'))
);

CREATE TABLE `task_votes` (
	`id` text PRIMARY KEY NOT NULL,
	`task_id` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')),
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);

ALTER TABLE `tasks` ADD COLUMN `sprint_id` text REFERENCES `sprints`(`id`) ON UPDATE no action ON DELETE set null;
ALTER TABLE `tasks` ADD COLUMN `task_type` text NOT NULL DEFAULT 'feature';
ALTER TABLE `tasks` ADD COLUMN `status` text NOT NULL DEFAULT 'triage';
ALTER TABLE `tasks` ADD COLUMN `requester_id` text REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null;
ALTER TABLE `tasks` ADD COLUMN `assignee_id` text REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null;
ALTER TABLE `tasks` ADD COLUMN `ai_effort_score` integer;
ALTER TABLE `tasks` ADD COLUMN `ai_impact_score` integer;
ALTER TABLE `tasks` ADD COLUMN `acceptance_criteria` text;
