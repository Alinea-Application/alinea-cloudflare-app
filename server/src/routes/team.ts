import { Hono } from "hono";
import { getAuth } from "../auth";
import { drizzle } from "drizzle-orm/d1";
import { projectMembers, projectInvites, user, projects } from "../db/schema";
import { eq, and } from "drizzle-orm";
import { crypto } from "better-auth";

export const teamRouter = new Hono<{ Bindings: { DB: D1Database } }>();

// Middleware to check authentication
teamRouter.use("*", async (c, next) => {
  const auth = getAuth(c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Unauthorized" }, 401);
  c.set("user", session.user);
  await next();
});

// Helper to check if current user is owner or admin of the project
async function checkProjectAdmin(c: any, projectId: string) {
  const db = drizzle(c.env.DB);
  const currentUser = c.get("user");
  const member = await db.select().from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, currentUser.id)))
    .get();
    
  if (!member || (member.role !== 'owner' && member.role !== 'admin')) {
    return false;
  }
  return true;
}

// Get team members and invites for a project
teamRouter.get("/:projectId", async (c) => {
  const db = drizzle(c.env.DB);
  const projectId = c.req.param("projectId");
  const currentUser = c.get("user");

  // Verify access (any member can view the team)
  const member = await db.select().from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, currentUser.id)))
    .get();
    
  if (!member) return c.json({ error: "Unauthorized" }, 403);

  const members = await db.select({
    id: projectMembers.id,
    userId: user.id,
    name: user.name,
    email: user.email,
    image: user.image,
    role: projectMembers.role,
    createdAt: projectMembers.createdAt,
  }).from(projectMembers)
    .innerJoin(user, eq(projectMembers.userId, user.id))
    .where(eq(projectMembers.projectId, projectId));

  const invites = await db.select({
    id: projectInvites.id,
    email: projectInvites.email,
    role: projectInvites.role,
    invitedBy: user.name,
    createdAt: projectInvites.createdAt,
  }).from(projectInvites)
    .innerJoin(user, eq(projectInvites.invitedBy, user.id))
    .where(eq(projectInvites.projectId, projectId));

  return c.json({ members, invites });
});

// Invite a user
teamRouter.post("/:projectId/invite", async (c) => {
  const projectId = c.req.param("projectId");
  const body = await c.req.json();
  const { email, role = 'member' } = body;
  
  if (!email) return c.json({ error: "Email is required" }, 400);
  
  const isAdmin = await checkProjectAdmin(c, projectId);
  if (!isAdmin) return c.json({ error: "Only admins can invite members" }, 403);
  
  const db = drizzle(c.env.DB);
  
  // Check if already a member
  const existingUser = await db.select().from(user).where(eq(user.email, email)).get();
  if (existingUser) {
    const isMember = await db.select().from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, existingUser.id)))
      .get();
    if (isMember) return c.json({ error: "User is already a member" }, 400);
  }
  
  // Check if already invited
  const existingInvite = await db.select().from(projectInvites)
    .where(and(eq(projectInvites.projectId, projectId), eq(projectInvites.email, email)))
    .get();
  if (existingInvite) return c.json({ error: "User is already invited" }, 400);

  const currentUser = c.get("user");
  const inviteId = crypto.randomUUID();
  
  await db.insert(projectInvites).values({
    id: inviteId,
    projectId,
    email,
    role,
    invitedBy: currentUser.id,
  });

  // TODO: Phase 3 - Send email using Cloudflare Workers send_email binding
  
  return c.json({ success: true, inviteId });
});

// Remove an invite
teamRouter.delete("/:projectId/invite/:inviteId", async (c) => {
  const projectId = c.req.param("projectId");
  const inviteId = c.req.param("inviteId");
  
  const isAdmin = await checkProjectAdmin(c, projectId);
  if (!isAdmin) return c.json({ error: "Unauthorized" }, 403);
  
  const db = drizzle(c.env.DB);
  await db.delete(projectInvites)
    .where(and(eq(projectInvites.id, inviteId), eq(projectInvites.projectId, projectId)));
    
  return c.json({ success: true });
});

// Remove a member
teamRouter.delete("/:projectId/member/:userId", async (c) => {
  const projectId = c.req.param("projectId");
  const targetUserId = c.req.param("userId");
  const currentUser = c.get("user");
  
  // Can remove themselves, otherwise must be admin
  if (targetUserId !== currentUser.id) {
    const isAdmin = await checkProjectAdmin(c, projectId);
    if (!isAdmin) return c.json({ error: "Unauthorized" }, 403);
  }
  
  const db = drizzle(c.env.DB);
  
  // Prevent removing the last owner
  const memberToRemove = await db.select().from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, targetUserId)))
    .get();
    
  if (memberToRemove?.role === 'owner') {
    const owners = await db.select().from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.role, 'owner')));
    if (owners.length <= 1) {
      return c.json({ error: "Cannot remove the last owner of the workspace" }, 400);
    }
  }

  await db.delete(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, targetUserId)));
    
  return c.json({ success: true });
});

// Update member role
teamRouter.put("/:projectId/member/:userId", async (c) => {
  const projectId = c.req.param("projectId");
  const targetUserId = c.req.param("userId");
  const { role } = await c.req.json();
  
  if (!['admin', 'member', 'owner'].includes(role)) {
    return c.json({ error: "Invalid role" }, 400);
  }

  const isAdmin = await checkProjectAdmin(c, projectId);
  if (!isAdmin) return c.json({ error: "Unauthorized" }, 403);
  
  const db = drizzle(c.env.DB);
  
  // Prevent demoting the last owner
  const memberToUpdate = await db.select().from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, targetUserId)))
    .get();
    
  if (memberToUpdate?.role === 'owner' && role !== 'owner') {
    const owners = await db.select().from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.role, 'owner')));
    if (owners.length <= 1) {
      return c.json({ error: "Cannot demote the last owner of the workspace" }, 400);
    }
  }

  await db.update(projectMembers)
    .set({ role })
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, targetUserId)));
    
  return c.json({ success: true });
});
