CREATE TABLE task_followers (
  id text PRIMARY KEY NOT NULL,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  task_id text NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES user(id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE UNIQUE INDEX task_followers_unique_idx ON task_followers(project_id, task_id, user_id);
--> statement-breakpoint
CREATE INDEX task_followers_user_idx ON task_followers(project_id, user_id);
--> statement-breakpoint
CREATE TABLE feature_notifications (
  id text PRIMARY KEY NOT NULL,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  task_id text NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  kind text NOT NULL,
  message text NOT NULL,
  created_at integer NOT NULL DEFAULT (strftime('%s', 'now')),
  read_at integer
);
--> statement-breakpoint
CREATE INDEX feature_notifications_inbox_idx ON feature_notifications(project_id, user_id, read_at, created_at);
--> statement-breakpoint
CREATE TRIGGER notify_feature_status AFTER UPDATE OF status ON tasks
WHEN OLD.status IS NOT NEW.status
BEGIN
  INSERT INTO feature_notifications(id, project_id, task_id, user_id, kind, message)
  SELECT lower(hex(randomblob(16))), NEW.project_id, NEW.id, f.user_id, 'status', 'Status changed to ' || NEW.status
  FROM task_followers f WHERE f.project_id = NEW.project_id AND f.task_id = NEW.id
  AND EXISTS (SELECT 1 FROM project_members m WHERE m.project_id = f.project_id AND m.user_id = f.user_id);
END;
--> statement-breakpoint
CREATE TRIGGER notify_feature_priority AFTER UPDATE OF priority ON tasks
WHEN OLD.priority IS NOT NEW.priority
BEGIN
  INSERT INTO feature_notifications(id, project_id, task_id, user_id, kind, message)
  SELECT lower(hex(randomblob(16))), NEW.project_id, NEW.id, f.user_id, 'priority', 'Priority changed to ' || coalesce(NEW.priority, 'Not set')
  FROM task_followers f WHERE f.project_id = NEW.project_id AND f.task_id = NEW.id
  AND EXISTS (SELECT 1 FROM project_members m WHERE m.project_id = f.project_id AND m.user_id = f.user_id);
END;
--> statement-breakpoint
CREATE TRIGGER notify_feature_comment AFTER INSERT ON task_comments
BEGIN
  INSERT INTO feature_notifications(id, project_id, task_id, user_id, kind, message)
  SELECT lower(hex(randomblob(16))), NEW.project_id, NEW.task_id, f.user_id, 'comment', 'New comment on this feature'
  FROM task_followers f JOIN tasks t ON t.id = f.task_id AND t.project_id = f.project_id
  WHERE f.project_id = NEW.project_id AND f.task_id = NEW.task_id
  AND EXISTS (SELECT 1 FROM project_members m WHERE m.project_id = f.project_id AND m.user_id = f.user_id);
END;
--> statement-breakpoint
CREATE TRIGGER notify_feature_release_assignment AFTER UPDATE OF release_id ON tasks
WHEN OLD.release_id IS NOT NEW.release_id
BEGIN
  INSERT INTO feature_notifications(id, project_id, task_id, user_id, kind, message)
  SELECT lower(hex(randomblob(16))), NEW.project_id, NEW.id, f.user_id, 'release', CASE WHEN NEW.release_id IS NULL THEN 'Removed from release' ELSE 'Release assignment changed' END
  FROM task_followers f WHERE f.project_id = NEW.project_id AND f.task_id = NEW.id
  AND EXISTS (SELECT 1 FROM project_members m WHERE m.project_id = f.project_id AND m.user_id = f.user_id);
END;
--> statement-breakpoint
CREATE TRIGGER notify_feature_release_status AFTER UPDATE OF status ON product_releases
WHEN OLD.status IS NOT NEW.status
BEGIN
  INSERT INTO feature_notifications(id, project_id, task_id, user_id, kind, message)
  SELECT lower(hex(randomblob(16))), t.project_id, t.id, f.user_id, 'release', 'Release status changed to ' || NEW.status
  FROM tasks t JOIN task_followers f ON f.project_id = t.project_id AND f.task_id = t.id
  WHERE t.project_id = NEW.project_id AND t.release_id = NEW.id
  AND EXISTS (SELECT 1 FROM project_members m WHERE m.project_id = f.project_id AND m.user_id = f.user_id);
END;
