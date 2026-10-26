import { Hono } from "hono";
import { getAuth } from "../auth";
import { drizzle } from "drizzle-orm/d1";
import { projectMembers, projectInvites, user, projects } from "../db/schema";
import { eq, and } from "drizzle-orm";
import { sendWorkspaceInviteEmail } from "../lib/email";

export const teamRouter = new Hono<{ Bindings: { DB: D1Database } }>();

function getOrigin(c: any): string {
  const origin = c.req.header("origin");
  if (origin && origin !== "null") return origin;
  const referer = c.req.header("referer");
  if (referer) {
    try {
      const u = new URL(referer);
      return u.origin;
    } catch {
      // ignore parsing error
    }
  }
  const configured = (c.env as any)?.APP_URL || (c.env as any)?.CLIENT_URL;
  if (configured) return configured.replace(/\/$/, "");
  return "http://localhost:5173";
}

// Middleware to check authentication: allows public access to invite preview GET
teamRouter.use("*", async (c, next) => {
  const path = c.req.path;
  const isPublicInviteGet =
    c.req.method === "GET" &&
    (/(?:^|\/)invite-token\/[^/]+$/.test(path) || /(?:^|\/)invite\/[^/]+$/.test(path));

  const auth = getAuth(c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });

  if (session) {
    c.set("user", session.user);
  } else if (!isPublicInviteGet) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  await next();
});

// Helper to check if current user is owner or admin of the project
async function checkProjectAdmin(c: any, projectId: string) {
  const db = drizzle(c.env.DB);
  const currentUser = c.get("user");
  if (!currentUser) return false;
  const member = await db.select().from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, currentUser.id)))
    .get();
    
  if (!member || (member.role !== 'owner' && member.role !== 'admin')) {
    return false;
  }
  return true;
}

// Shared handler to create an invite
async function handleCreateInvite(c: any, projectId: string, email: string, role: string = 'member') {
  if (!projectId) return c.json({ error: "Project ID is required" }, 400);
  if (!email || !email.trim()) return c.json({ error: "Email is required" }, 400);

  const normalizedEmail = email.toLowerCase().trim();
  const validRole = ['admin', 'member'].includes(role) ? role : 'member';

  const isAdmin = await checkProjectAdmin(c, projectId);
  if (!isAdmin) return c.json({ error: "Only admins can invite members" }, 403);

  const db = drizzle(c.env.DB);

  // Check if project exists
  const project = await db.select().from(projects).where(eq(projects.id, projectId)).get();
  if (!project) return c.json({ error: "Project not found" }, 404);

  // Check if already a member
  const existingUser = await db.select().from(user).where(eq(user.email, normalizedEmail)).get();
  if (existingUser) {
    const isMember = await db.select().from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, existingUser.id)))
      .get();
    if (isMember) return c.json({ error: "User is already a member" }, 400);
  }

  // Check if already invited
  const existingInvite = await db.select().from(projectInvites)
    .where(and(eq(projectInvites.projectId, projectId), eq(projectInvites.email, normalizedEmail)))
    .get();

  const isExpired = existingInvite?.expiresAt
    ? new Date(existingInvite.expiresAt).getTime() < Date.now()
    : false;

  if (existingInvite && !isExpired) {
    return c.json({ error: "User is already invited" }, 400);
  }

  // If expired, clean up the stale invite
  if (existingInvite && isExpired) {
    await db.delete(projectInvites).where(eq(projectInvites.id, existingInvite.id));
  }

  const currentUser = c.get("user");
  const inviteId = crypto.randomUUID();
  const token = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await db.insert(projectInvites).values({
    id: inviteId,
    projectId,
    email: normalizedEmail,
    role: validRole,
    token,
    expiresAt,
    invitedBy: currentUser.id,
  });

  const origin = getOrigin(c);
  const inviteLink = `${origin}/invite/${token}`;

  await sendWorkspaceInviteEmail({
    to: normalizedEmail,
    workspaceName: project.name,
    inviterName: currentUser.name || currentUser.email || "A team member",
    inviteLink,
    role: validRole,
    env: c.env,
  });

  const inviteRecord = {
    id: inviteId,
    projectId,
    email: normalizedEmail,
    role: validRole,
    token,
    expiresAt,
    invitedBy: currentUser.name || currentUser.email,
    inviteLink,
  };

  return c.json({
    success: true,
    inviteId,
    token,
    inviteLink,
    invite: inviteRecord,
  });
}

// Shared handler to get public invite preview by token
async function handleGetInvitePreview(c: any, tokenParam?: string) {
  const token = (tokenParam || c.req.param("token") || "").trim();
  if (!token) {
    return c.json({ error: "Invalid invite token" }, 400);
  }

  const db = drizzle(c.env.DB);
  const invite = await db.select({
    id: projectInvites.id,
    projectId: projectInvites.projectId,
    email: projectInvites.email,
    role: projectInvites.role,
    token: projectInvites.token,
    expiresAt: projectInvites.expiresAt,
    inviterName: user.name,
    inviterEmail: user.email,
    projectName: projects.name,
    projectSlug: projects.slug,
  })
    .from(projectInvites)
    .innerJoin(projects, eq(projectInvites.projectId, projects.id))
    .innerJoin(user, eq(projectInvites.invitedBy, user.id))
    .where(eq(projectInvites.token, token))
    .get();

  if (!invite) {
    return c.json({ error: "Invitation not found" }, 404);
  }

  const isExpired = invite.expiresAt
    ? new Date(invite.expiresAt).getTime() < Date.now()
    : false;

  if (isExpired) {
    return c.json({ error: "Invitation has expired" }, 410);
  }

  return c.json({
    id: invite.id,
    projectId: invite.projectId,
    projectName: invite.projectName,
    projectSlug: invite.projectSlug,
    inviterName: invite.inviterName || invite.inviterEmail,
    inviterEmail: invite.inviterEmail,
    role: invite.role,
    email: invite.email,
    expiresAt: invite.expiresAt,
  });
}

// Shared handler to accept an invite by token
async function handleAcceptInvite(c: any, tokenParam?: string) {
  const currentUser = c.get("user");
  if (!currentUser) {
    return c.json({ error: "Unauthorized. Please sign in to accept this invitation." }, 401);
  }

  const token = (tokenParam || c.req.param("token") || "").trim();
  if (!token) {
    return c.json({ error: "Invalid invite token" }, 400);
  }

  const db = drizzle(c.env.DB);
  const invite = await db.select({
    id: projectInvites.id,
    projectId: projectInvites.projectId,
    email: projectInvites.email,
    role: projectInvites.role,
    expiresAt: projectInvites.expiresAt,
    projectSlug: projects.slug,
  })
    .from(projectInvites)
    .innerJoin(projects, eq(projectInvites.projectId, projects.id))
    .where(eq(projectInvites.token, token))
    .get();

  if (!invite) {
    return c.json({ error: "Invitation not found" }, 404);
  }

  const isExpired = invite.expiresAt
    ? new Date(invite.expiresAt).getTime() < Date.now()
    : false;

  if (isExpired) {
    return c.json({ error: "Invitation has expired" }, 410);
  }

  // Check if current user is already a member
  const existingMember = await db.select().from(projectMembers)
    .where(and(eq(projectMembers.projectId, invite.projectId), eq(projectMembers.userId, currentUser.id)))
    .get();

  if (!existingMember) {
    await db.insert(projectMembers).values({
      id: crypto.randomUUID(),
      projectId: invite.projectId,
      userId: currentUser.id,
      role: invite.role,
    });
  }

  // Consume (delete) the invitation
  await db.delete(projectInvites).where(eq(projectInvites.id, invite.id));

  return c.json({
    success: true,
    projectId: invite.projectId,
    projectSlug: invite.projectSlug,
  });
}

// --- Specific Routes ---

// 1. GET /api/projects/team/invites?projectId=...
teamRouter.get("/invites", async (c) => {
  const projectId = c.req.query("projectId");
  if (!projectId) {
    return c.json({ error: "projectId query parameter is required" }, 400);
  }

  const currentUser = c.get("user");
  const db = drizzle(c.env.DB);

  // Verify access (must be member)
  const member = await db.select().from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, currentUser.id)))
    .get();

  if (!member) return c.json({ error: "Unauthorized" }, 403);

  const rawInvites = await db.select({
    id: projectInvites.id,
    projectId: projectInvites.projectId,
    email: projectInvites.email,
    role: projectInvites.role,
    token: projectInvites.token,
    expiresAt: projectInvites.expiresAt,
    invitedBy: user.name,
    createdAt: projectInvites.createdAt,
  })
    .from(projectInvites)
    .innerJoin(user, eq(projectInvites.invitedBy, user.id))
    .where(eq(projectInvites.projectId, projectId));

  const origin = getOrigin(c);
  const invites = rawInvites.map((inv) => ({
    ...inv,
    inviteLink: inv.token ? `${origin}/invite/${inv.token}` : `${origin}/invite/${inv.id}`,
  }));

  return c.json({ invites });
});

// 2. Invite creation via POST /api/projects/team/invite (body: { projectId, email, role })
teamRouter.post("/invite", async (c) => {
  const body = await c.req.json();
  const { projectId, email, role = 'member' } = body;
  return handleCreateInvite(c, projectId, email, role);
});

// 3. Token lookup: GET /api/projects/team/invite-token/:token
teamRouter.get("/invite-token/:token", async (c) => {
  return handleGetInvitePreview(c);
});

// 4. Token lookup alias: GET /api/projects/team/invite/:token
teamRouter.get("/invite/:token", async (c) => {
  return handleGetInvitePreview(c);
});

// 5. Accept invite: POST /api/projects/team/invite-token/:token/accept
teamRouter.post("/invite-token/:token/accept", async (c) => {
  return handleAcceptInvite(c);
});

// 6. Accept invite alias: POST /api/projects/team/invite/:token/accept
teamRouter.post("/invite/:token/accept", async (c) => {
  return handleAcceptInvite(c);
});

// --- Parameterized Project Routes ---

// GET /api/projects/team/:projectId (members & invites with links)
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

  const rawInvites = await db.select({
    id: projectInvites.id,
    email: projectInvites.email,
    role: projectInvites.role,
    token: projectInvites.token,
    expiresAt: projectInvites.expiresAt,
    invitedBy: user.name,
    createdAt: projectInvites.createdAt,
  }).from(projectInvites)
    .innerJoin(user, eq(projectInvites.invitedBy, user.id))
    .where(eq(projectInvites.projectId, projectId));

  const origin = getOrigin(c);
  const invites = rawInvites.map((inv) => ({
    ...inv,
    inviteLink: inv.token ? `${origin}/invite/${inv.token}` : `${origin}/invite/${inv.id}`,
  }));

  return c.json({ members, invites });
});

// POST /api/projects/team/:projectId/invite
teamRouter.post("/:projectId/invite", async (c) => {
  const projectId = c.req.param("projectId");
  const body = await c.req.json();
  const { email, role = 'member' } = body;
  return handleCreateInvite(c, projectId, email, role);
});

// DELETE /api/projects/team/:projectId/invite/:inviteId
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

// DELETE /api/projects/team/:projectId/member/:userId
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

// PUT /api/projects/team/:projectId/member/:userId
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
