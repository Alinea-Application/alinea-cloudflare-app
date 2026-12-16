CREATE TABLE `task_implementation_links` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL,
  `task_id` text NOT NULL,
  `system` text NOT NULL,
  `identifier` text NOT NULL,
  `title` text NOT NULL,
  `url` text NOT NULL,
  `status` text,
  `created_at` integer DEFAULT (strftime('%s', 'now')),
  FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE cascade,
  FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `task_impl_links_project_task_idx` ON `task_implementation_links` (`project_id`, `task_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `task_impl_links_unique_url_idx` ON `task_implementation_links` (`project_id`, `task_id`, `url`);
