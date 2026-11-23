CREATE TABLE `work_teams` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '',
	`color` text DEFAULT 'text-primary bg-primary-container border-primary/30' NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `work_teams_project_id_idx` ON `work_teams` (`project_id`);
--> statement-breakpoint
CREATE TABLE `work_team_members` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`team_id` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`team_id`) REFERENCES `work_teams`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `work_team_members_project_id_idx` ON `work_team_members` (`project_id`);
--> statement-breakpoint
CREATE INDEX `work_team_members_team_id_idx` ON `work_team_members` (`team_id`);
--> statement-breakpoint
CREATE INDEX `work_team_members_user_id_idx` ON `work_team_members` (`user_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `work_team_members_team_user_idx` ON `work_team_members` (`team_id`, `user_id`);
--> statement-breakpoint
CREATE TABLE `task_user_assignees` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`task_id` text NOT NULL,
	`user_id` text NOT NULL,
	`assigned_at` integer DEFAULT (strftime('%s', 'now')),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `task_user_assignees_project_id_idx` ON `task_user_assignees` (`project_id`);
--> statement-breakpoint
CREATE INDEX `task_user_assignees_task_id_idx` ON `task_user_assignees` (`task_id`);
--> statement-breakpoint
CREATE INDEX `task_user_assignees_user_id_idx` ON `task_user_assignees` (`user_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `task_user_assignees_task_user_idx` ON `task_user_assignees` (`task_id`, `user_id`);
--> statement-breakpoint
CREATE TABLE `task_team_assignees` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`task_id` text NOT NULL,
	`team_id` text NOT NULL,
	`assigned_at` integer DEFAULT (strftime('%s', 'now')),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`team_id`) REFERENCES `work_teams`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `task_team_assignees_project_id_idx` ON `task_team_assignees` (`project_id`);
--> statement-breakpoint
CREATE INDEX `task_team_assignees_task_id_idx` ON `task_team_assignees` (`task_id`);
--> statement-breakpoint
CREATE INDEX `task_team_assignees_team_id_idx` ON `task_team_assignees` (`team_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `task_team_assignees_task_team_idx` ON `task_team_assignees` (`task_id`, `team_id`);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`key` text NOT NULL,
	`description` text DEFAULT '',
	`created_at` integer DEFAULT (strftime('%s', 'now')),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `products_project_id_idx` ON `products` (`project_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `products_project_key_idx` ON `products` (`project_id`, `key`);
--> statement-breakpoint
CREATE TABLE `product_releases` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`product_id` text NOT NULL,
	`version` text NOT NULL,
	`name` text NOT NULL,
	`status` text DEFAULT 'planned' NOT NULL,
	`release_date` integer,
	`notes` text DEFAULT '',
	`created_at` integer DEFAULT (strftime('%s', 'now')),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `product_releases_project_id_idx` ON `product_releases` (`project_id`);
--> statement-breakpoint
CREATE INDEX `product_releases_product_id_idx` ON `product_releases` (`product_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `product_releases_product_version_idx` ON `product_releases` (`product_id`, `version`);
--> statement-breakpoint
CREATE TABLE `milestones` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`product_id` text,
	`title` text NOT NULL,
	`description` text DEFAULT '',
	`target_date` integer NOT NULL,
	`status` text DEFAULT 'upcoming' NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX `milestones_project_id_idx` ON `milestones` (`project_id`);
--> statement-breakpoint
CREATE INDEX `milestones_product_id_idx` ON `milestones` (`product_id`);
--> statement-breakpoint
CREATE INDEX `milestones_target_date_idx` ON `milestones` (`target_date`);
--> statement-breakpoint
CREATE TABLE `task_dependencies` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`task_id` text NOT NULL,
	`depends_on_task_id` text NOT NULL,
	`dependency_type` text DEFAULT 'blocks' NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`depends_on_task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `task_dependencies_project_id_idx` ON `task_dependencies` (`project_id`);
--> statement-breakpoint
CREATE INDEX `task_dependencies_task_id_idx` ON `task_dependencies` (`task_id`);
--> statement-breakpoint
CREATE INDEX `task_dependencies_depends_on_idx` ON `task_dependencies` (`depends_on_task_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `task_dependencies_pair_idx` ON `task_dependencies` (`task_id`, `depends_on_task_id`);
--> statement-breakpoint
CREATE TABLE `task_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`task_id` text NOT NULL,
	`version_number` integer NOT NULL,
	`changed_by` text,
	`change_summary` text NOT NULL,
	`snapshot` text NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`changed_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX `task_versions_project_id_idx` ON `task_versions` (`project_id`);
--> statement-breakpoint
CREATE INDEX `task_versions_task_id_idx` ON `task_versions` (`task_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `task_versions_task_version_idx` ON `task_versions` (`task_id`, `version_number`);
--> statement-breakpoint
CREATE TABLE `task_comments` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`task_id` text NOT NULL,
	`user_id` text NOT NULL,
	`parent_id` text,
	`content` text NOT NULL,
	`mentions` text DEFAULT '[]' NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')),
	`updated_at` integer,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `task_comments_project_id_idx` ON `task_comments` (`project_id`);
--> statement-breakpoint
CREATE INDEX `task_comments_task_id_idx` ON `task_comments` (`task_id`);
--> statement-breakpoint
CREATE INDEX `task_comments_parent_id_idx` ON `task_comments` (`parent_id`);
--> statement-breakpoint
ALTER TABLE `tasks` ADD COLUMN `product_id` text REFERENCES `products`(`id`) ON UPDATE no action ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE `tasks` ADD COLUMN `release_id` text REFERENCES `product_releases`(`id`) ON UPDATE no action ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE `tasks` ADD COLUMN `milestone_id` text REFERENCES `milestones`(`id`) ON UPDATE no action ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE `tasks` ADD COLUMN `ai_priority_reason` text;
--> statement-breakpoint
CREATE INDEX `tasks_project_id_idx` ON `tasks` (`project_id`);
--> statement-breakpoint
CREATE INDEX `tasks_product_id_idx` ON `tasks` (`product_id`);
--> statement-breakpoint
CREATE INDEX `tasks_release_id_idx` ON `tasks` (`release_id`);
--> statement-breakpoint
CREATE INDEX `tasks_milestone_id_idx` ON `tasks` (`milestone_id`);
