import { Hono } from "hono";
import { getAuth } from "../auth";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import { eq, and } from "drizzle-orm";

export const projectsRouter = new Hono<{ Bindings: { DB: D1Database } }>();

projectsRouter.use("*", async (c, next) => {
  const auth = getAuth(c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Unauthorized" }, 401);
  c.set("user", session.user);
  await next();
});

// Get current user's pending invites
projectsRouter.get('/invites', async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const user = c.get('user');

  const invites = await db.select({
    id: schema.projectInvites.id,
    projectId: schema.projectInvites.projectId,
    projectName: schema.projects.name,
    role: schema.projectInvites.role,
    invitedBy: schema.user.name,
    createdAt: schema.projectInvites.createdAt,
  }).from(schema.projectInvites)
    .innerJoin(schema.projects, eq(schema.projectInvites.projectId, schema.projects.id))
    .innerJoin(schema.user, eq(schema.projectInvites.invitedBy, schema.user.id))
    .where(eq(schema.projectInvites.email, user.email as string));

  return c.json(invites);
});

// Accept an invite
projectsRouter.post('/invites/:inviteId/accept', async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const user = c.get('user');
  const inviteId = c.req.param('inviteId');

  const invite = await db.select().from(schema.projectInvites)
    .where(and(eq(schema.projectInvites.id, inviteId), eq(schema.projectInvites.email, user.email as string)))
    .get();

  if (!invite) return c.json({ error: "Invite not found or unauthorized" }, 404);

  // Check if already a member
  const existing = await db.select().from(schema.projectMembers)
    .where(and(eq(schema.projectMembers.projectId, invite.projectId), eq(schema.projectMembers.userId, user.id as string)))
    .get();

  if (!existing) {
    await db.insert(schema.projectMembers).values({
      id: crypto.randomUUID(),
      projectId: invite.projectId,
      userId: user.id as string,
      role: invite.role
    });
  }

  // Delete invite
  await db.delete(schema.projectInvites).where(eq(schema.projectInvites.id, inviteId));

  const project = await db.select().from(schema.projects).where(eq(schema.projects.id, invite.projectId)).get();
  if (!project) return c.json({ error: "Project not found" }, 404);

  return c.json({ success: true, project: { id: project.id, name: project.name, slug: project.slug, role: invite.role } });
});

// List all projects the user is a member of
projectsRouter.get('/', async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const user = c.get('user');

  const userProjects = await db
    .select({
      id: schema.projects.id,
      name: schema.projects.name,
      slug: schema.projects.slug,
      role: schema.projectMembers.role
    })
    .from(schema.projectMembers)
    .innerJoin(schema.projects, eq(schema.projectMembers.projectId, schema.projects.id))
    .where(eq(schema.projectMembers.userId, user.id as string));

  return c.json(userProjects);
});

// Create a new project
projectsRouter.post('/', async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const user = c.get('user');

  const { name } = await c.req.json();
  if (!name) return c.json({ error: 'Name is required' }, 400);

  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Math.random().toString(36).substring(2, 6);
  const projectId = crypto.randomUUID();

  await db.insert(schema.projects).values({
    id: projectId,
    name,
    slug
  });

  await db.insert(schema.projectMembers).values({
    id: crypto.randomUUID(),
    projectId,
    userId: user.id as string,
    role: 'owner'
  });
  
  // Create a default board and some columns for the new project
  const boardId = crypto.randomUUID();
  await db.insert(schema.boards).values({
    id: boardId,
    projectId,
    name: 'Main Board'
  });
  
  await db.insert(schema.columns).values([
    { id: crypto.randomUUID(), boardId, name: 'Unprocessed', order: 0 },
    { id: crypto.randomUUID(), boardId, name: 'Under Review', order: 1 },
    { id: crypto.randomUUID(), boardId, name: 'Planned', order: 2 },
    { id: crypto.randomUUID(), boardId, name: 'Done', order: 3 },
  ]);

  return c.json({ id: projectId, name, slug, role: 'owner' }, 201);
});

// Join an existing project by slug
projectsRouter.post('/join', async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const user = c.get('user');

  const { slug } = await c.req.json();
  if (!slug) return c.json({ error: 'Slug is required' }, 400);

  const project = await db.select().from(schema.projects).where(eq(schema.projects.slug, slug)).get();
  if (!project) return c.json({ error: 'Project not found' }, 404);

  // Check if already a member
  const existing = await db.select().from(schema.projectMembers)
    .where(eq(schema.projectMembers.projectId, project.id))
    .where(eq(schema.projectMembers.userId, user.id as string))
    .get();

  if (!existing) {
    await db.insert(schema.projectMembers).values({
      id: crypto.randomUUID(),
      projectId: project.id,
      userId: user.id as string,
      role: 'member'
    });
  }

  return c.json({ id: project.id, name: project.name, slug: project.slug, role: existing ? existing.role : 'member' }, 200);
});

// Delete a project
projectsRouter.delete('/:id', async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const user = c.get('user');
  const projectId = c.req.param('id');

  // Verify the user is an owner of this project
  const membership = await db.select()
    .from(schema.projectMembers)
    .where(eq(schema.projectMembers.projectId, projectId))
    .where(eq(schema.projectMembers.userId, user.id as string))
    .get();

  if (!membership || membership.role !== 'owner') {
    return c.json({ error: 'Forbidden: Only owners can delete projects' }, 403);
  }

  // Delete the project (cascades to members, boards, tasks in D1)
  await db.delete(schema.projects).where(eq(schema.projects.id, projectId));

  return c.json({ success: true, message: 'Project deleted successfully' }, 200);
});
