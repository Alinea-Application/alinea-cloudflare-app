import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

// --- Better Auth Core Tables ---

export const user = sqliteTable("user", {
	id: text("id").primaryKey(),
	name: text("name").notNull(),
	email: text("email").notNull().unique(),
	emailVerified: integer("emailVerified", { mode: "boolean" }).notNull(),
	image: text("image"),
	createdAt: integer("createdAt", { mode: "timestamp" }).notNull(),
	updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull(),
  // Our custom fields
  role: text('role').default('customer').notNull(),
});

export const userSettings = sqliteTable("user_settings", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: 'cascade' }),
  theme: text("theme").default('system').notNull(),
});

export const session = sqliteTable("session", {
	id: text("id").primaryKey(),
	expiresAt: integer("expiresAt", { mode: "timestamp" }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull(),
	ipAddress: text("ipAddress"),
	userAgent: text("userAgent"),
	userId: text("userId").notNull().references(() => user.id),
});

export const account = sqliteTable("account", {
	id: text("id").primaryKey(),
	accountId: text("accountId").notNull(),
	providerId: text("providerId").notNull(),
	userId: text("userId").notNull().references(() => user.id),
	accessToken: text("accessToken"),
	refreshToken: text("refreshToken"),
	idToken: text("idToken"),
  accessTokenExpiresAt: integer("accessTokenExpiresAt", { mode: "timestamp" }),
  refreshTokenExpiresAt: integer("refreshTokenExpiresAt", { mode: "timestamp" }),
  scope: text("scope"),
	password: text("password"),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull(),
});

export const verification = sqliteTable("verification", {
	id: text("id").primaryKey(),
	identifier: text("identifier").notNull(),
	value: text("value").notNull(),
	expiresAt: integer("expiresAt", { mode: "timestamp" }).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }),
  updatedAt: integer("updatedAt", { mode: "timestamp" }),
});

// --- Application Core Tables ---

// Projects (Like Jira Projects)
export const projects = sqliteTable('projects', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  
  // Billing
  tier: text('tier').default('free').notNull(), // 'free', 'pro', 'enterprise'
  stripeCustomerId: text('stripe_customer_id'),
  stripeSubscriptionId: text('stripe_subscription_id'),
  
  // Customizable Definition of Done preset
  dodPreset: text('dod_preset'),
  
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
});

export const projectMembers = sqliteTable('project_members', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  role: text('role').default('member').notNull(), // 'owner', 'admin', 'member'
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
});

export const projectInvites = sqliteTable('project_invites', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  role: text('role').default('member').notNull(),
  token: text('token').default(''),
  expiresAt: integer('expires_at', { mode: 'timestamp' }),
  invitedBy: text('invited_by').notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
});

export const workspaceAiUsage = sqliteTable('workspace_ai_usage', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  date: text('date').notNull(), // 'YYYY-MM-DD'
  count: integer('count').default(0).notNull(),
});

// Workspaces / Boards within a Project
export const boards = sqliteTable('boards', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
});

// Kanban Columns (e.g., Todo, In Progress, Done, Trending, Under Review)
export const columns = sqliteTable('columns', {
  id: text('id').primaryKey(),
  boardId: text('board_id').notNull().references(() => boards.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  order: integer('order').notNull(),
  color: text('color').default('text-foreground bg-surface border-border'),
});

// Sprints / Release Milestones within a Project
export const sprints = sqliteTable('sprints', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  name: text('name').notNull(), // e.g., "Sprint 23"
  startDate: integer('start_date', { mode: 'timestamp' }),
  endDate: integer('end_date', { mode: 'timestamp' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
});

// --- Work Teams & Multi-Assignment (RF18, RF37) ---

export const workTeams = sqliteTable('work_teams', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description').default(''),
  color: text('color').default('text-primary bg-primary-container border-primary/30').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
}, (table) => [
  index('work_teams_project_id_idx').on(table.projectId),
]);

export const workTeamMembers = sqliteTable('work_team_members', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  teamId: text('team_id').notNull().references(() => workTeams.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
}, (table) => [
  index('work_team_members_project_id_idx').on(table.projectId),
  index('work_team_members_team_id_idx').on(table.teamId),
  index('work_team_members_user_id_idx').on(table.userId),
  uniqueIndex('work_team_members_team_user_idx').on(table.teamId, table.userId),
]);

// --- Products & Releases (RF23) ---

export const products = sqliteTable('products', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  key: text('key').notNull(),
  description: text('description').default(''),
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
}, (table) => [
  index('products_project_id_idx').on(table.projectId),
  uniqueIndex('products_project_key_idx').on(table.projectId, table.key),
]);

export const productReleases = sqliteTable('product_releases', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  productId: text('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  version: text('version').notNull(),
  name: text('name').notNull(),
  status: text('status').default('planned').notNull(), // 'planned', 'in_progress', 'released'
  releaseDate: integer('release_date', { mode: 'timestamp' }),
  notes: text('notes').default(''),
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
}, (table) => [
  index('product_releases_project_id_idx').on(table.projectId),
  index('product_releases_product_id_idx').on(table.productId),
  uniqueIndex('product_releases_product_version_idx').on(table.productId, table.version),
]);

// --- Milestones (RF24) ---

export const milestones = sqliteTable('milestones', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  productId: text('product_id').references(() => products.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  description: text('description').default(''),
  targetDate: integer('target_date', { mode: 'timestamp' }).notNull(),
  status: text('status').default('upcoming').notNull(), // 'upcoming', 'achieved', 'at_risk'
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
}, (table) => [
  index('milestones_project_id_idx').on(table.projectId),
  index('milestones_product_id_idx').on(table.productId),
  index('milestones_target_date_idx').on(table.targetDate),
]);

// Tasks / Feature Requests (The universal work item)
export const tasks = sqliteTable('tasks', {
  id: text('id').primaryKey(), // e.g., "FEATURE-104"
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  columnId: text('column_id').references(() => columns.id, { onDelete: 'set null' }),
  sprintId: text('sprint_id').references(() => sprints.id, { onDelete: 'set null' }),
  
  // Core Info
  title: text('title').notNull(),
  description: text('description'),
  taskType: text('task_type').default('feature').notNull(), // 'feature', 'story', 'bug'
  status: text('status').default('triage').notNull(),
  
  // Custom metadata for personas
  requesterId: text('requester_id').references(() => user.id, { onDelete: 'set null' }),
  /**
   * @deprecated Retained as nullable for backward compatibility with existing routes (analytics, features).
   * Multi-entity assignment for RF18 & RF37 uses `taskUserAssignees` and `taskTeamAssignees`.
   */
  assigneeId: text('assignee_id').references(() => user.id, { onDelete: 'set null' }),
  votes: integer('votes').default(0).notNull(),
  aiEffortScore: integer('ai_effort_score'),
  aiImpactScore: integer('ai_impact_score'),
  acceptanceCriteria: text('acceptance_criteria'),

  // Prioritization & Categorization
  category: text('category').default('UI/UX'),
  priority: text('priority').default('Medium'),
  impact: integer('impact').default(3),
  effort: integer('effort').default(3),
  userStory: text('user_story'),
  tags: text('tags'),
  updatedAt: integer('updated_at', { mode: 'timestamp' }),

  // Wave 0 Confluence RF Additions
  productId: text('product_id').references(() => products.id, { onDelete: 'set null' }),
  releaseId: text('release_id').references(() => productReleases.id, { onDelete: 'set null' }),
  milestoneId: text('milestone_id').references(() => milestones.id, { onDelete: 'set null' }),
  aiPriorityReason: text('ai_priority_reason'),
  
  order: integer('order').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
}, (table) => [
  index('tasks_project_id_idx').on(table.projectId),
  index('tasks_product_id_idx').on(table.productId),
  index('tasks_release_id_idx').on(table.releaseId),
  index('tasks_milestone_id_idx').on(table.milestoneId),
]);

export const taskUserAssignees = sqliteTable('task_user_assignees', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  taskId: text('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  assignedAt: integer('assigned_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
}, (table) => [
  index('task_user_assignees_project_id_idx').on(table.projectId),
  index('task_user_assignees_task_id_idx').on(table.taskId),
  index('task_user_assignees_user_id_idx').on(table.userId),
  uniqueIndex('task_user_assignees_task_user_idx').on(table.taskId, table.userId),
]);

export const taskTeamAssignees = sqliteTable('task_team_assignees', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  taskId: text('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
  teamId: text('team_id').notNull().references(() => workTeams.id, { onDelete: 'cascade' }),
  assignedAt: integer('assigned_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
}, (table) => [
  index('task_team_assignees_project_id_idx').on(table.projectId),
  index('task_team_assignees_task_id_idx').on(table.taskId),
  index('task_team_assignees_team_id_idx').on(table.teamId),
  uniqueIndex('task_team_assignees_task_team_idx').on(table.taskId, table.teamId),
]);

// Track which users voted for which tasks
export const taskVotes = sqliteTable('task_votes', {
  id: text('id').primaryKey(),
  taskId: text('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
});

// --- Dependencies (RF25) ---

export const taskDependencies = sqliteTable('task_dependencies', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  taskId: text('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
  dependsOnTaskId: text('depends_on_task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
  dependencyType: text('dependency_type').default('blocks').notNull(), // 'blocks', 'relates_to'
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
}, (table) => [
  index('task_dependencies_project_id_idx').on(table.projectId),
  index('task_dependencies_task_id_idx').on(table.taskId),
  index('task_dependencies_depends_on_idx').on(table.dependsOnTaskId),
  uniqueIndex('task_dependencies_pair_idx').on(table.taskId, table.dependsOnTaskId),
]);

// --- Version History & Audit Trail (RF03, RNF10, RNF27) ---

export const taskVersions = sqliteTable('task_versions', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  taskId: text('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
  versionNumber: integer('version_number').notNull(),
  changedBy: text('changed_by').references(() => user.id, { onDelete: 'set null' }),
  changeSummary: text('change_summary').notNull(),
  snapshot: text('snapshot').notNull(), // JSON serialized task snapshot
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
}, (table) => [
  index('task_versions_project_id_idx').on(table.projectId),
  index('task_versions_task_id_idx').on(table.taskId),
  uniqueIndex('task_versions_task_version_idx').on(table.taskId, table.versionNumber),
]);

// --- Threaded Comments & @Mentions (RF33, RF34, RF35) ---

export const taskComments = sqliteTable('task_comments', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  taskId: text('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  parentId: text('parent_id'), // Self-reference for nested threads
  content: text('content').notNull(),
  mentions: text('mentions').default('[]').notNull(), // JSON string array of user IDs
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
  updatedAt: integer('updated_at', { mode: 'timestamp' }),
}, (table) => [
  index('task_comments_project_id_idx').on(table.projectId),
  index('task_comments_task_id_idx').on(table.taskId),
  index('task_comments_parent_id_idx').on(table.parentId),
]);

// --- Type Exports ---

export type WorkTeam = typeof workTeams.$inferSelect;
export type NewWorkTeam = typeof workTeams.$inferInsert;
export type WorkTeamMember = typeof workTeamMembers.$inferSelect;
export type NewWorkTeamMember = typeof workTeamMembers.$inferInsert;
export type TaskUserAssignee = typeof taskUserAssignees.$inferSelect;
export type NewTaskUserAssignee = typeof taskUserAssignees.$inferInsert;
export type TaskTeamAssignee = typeof taskTeamAssignees.$inferSelect;
export type NewTaskTeamAssignee = typeof taskTeamAssignees.$inferInsert;
export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;
export type ProductRelease = typeof productReleases.$inferSelect;
export type NewProductRelease = typeof productReleases.$inferInsert;
export type Milestone = typeof milestones.$inferSelect;
export type NewMilestone = typeof milestones.$inferInsert;
export type TaskDependency = typeof taskDependencies.$inferSelect;
export type NewTaskDependency = typeof taskDependencies.$inferInsert;
export type TaskVersion = typeof taskVersions.$inferSelect;
export type NewTaskVersion = typeof taskVersions.$inferInsert;
export type TaskComment = typeof taskComments.$inferSelect;
export type NewTaskComment = typeof taskComments.$inferInsert;
export type Task = typeof tasks.$inferSelect;
export type NewTask = typeof tasks.$inferInsert;

// External development artifacts linked to a requirement (US-22).
export const taskImplementationLinks = sqliteTable('task_implementation_links', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  taskId: text('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
  system: text('system').notNull(),
  identifier: text('identifier').notNull(),
  title: text('title').notNull(),
  url: text('url').notNull(),
  status: text('status'),
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
}, (table) => [
  index('task_impl_links_project_task_idx').on(table.projectId, table.taskId),
  uniqueIndex('task_impl_links_unique_url_idx').on(table.projectId, table.taskId, table.url),
]);

// US-25: opt-in feature subscriptions and private in-app notifications.
export const taskFollowers = sqliteTable('task_followers', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  taskId: text('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
}, (table) => [
  uniqueIndex('task_followers_unique_idx').on(table.projectId, table.taskId, table.userId),
  index('task_followers_user_idx').on(table.projectId, table.userId),
]);

export const featureNotifications = sqliteTable('feature_notifications', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  taskId: text('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  message: text('message').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(strftime('%s', 'now'))`),
  readAt: integer('read_at', { mode: 'timestamp' }),
}, (table) => [
  index('feature_notifications_inbox_idx').on(table.projectId, table.userId, table.readAt, table.createdAt),
]);
