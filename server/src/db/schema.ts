import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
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
  assigneeId: text('assignee_id').references(() => user.id, { onDelete: 'set null' }),
  votes: integer('votes').default(0).notNull(),
  aiEffortScore: integer('ai_effort_score'),
  aiImpactScore: integer('ai_impact_score'),
  acceptanceCriteria: text('acceptance_criteria'),

  // Wave 0 Additions
  category: text('category').default('UI/UX'),
  priority: text('priority').default('Medium'),
  impact: integer('impact').default(3),
  effort: integer('effort').default(3),
  userStory: text('user_story'),
  tags: text('tags'),
  updatedAt: integer('updated_at', { mode: 'timestamp' }),
  
  order: integer('order').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
});

// Track which users voted for which tasks
export const taskVotes = sqliteTable('task_votes', {
  id: text('id').primaryKey(),
  taskId: text('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(strftime('%s', 'now'))`),
});
