import { Hono } from "hono";
import { getAuth } from "../auth";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import { eq, and, desc, asc } from "drizzle-orm";
import { safeParse } from "valibot";
import {
  createVersionSnapshotSchema,
  createCommentSchema,
  createImplementationLinkSchema,
} from "../schemas/traceability";

export const traceabilityRouter = new Hono<{ Bindings: { DB: D1Database } }>();

// Auth Middleware: Protect /api/traceability routes
traceabilityRouter.use("*", async (c, next) => {
  const auth = getAuth(c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });

  if (!session) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  c.set("user", session.user);
  await next();
});

// GET /api/traceability/:taskId : Full Traceability Graph (RF32, RNF26)
traceabilityRouter.get("/:taskId", async (c) => {
  const taskId = c.req.param("taskId");
  const projectId = c.req.query("projectId");

  if (!projectId) {
    return c.json({ error: "projectId is required" }, 400);
  }

  const db = drizzle(c.env.DB);

  // 1. Fetch task
  const [task] = await db
    .select()
    .from(schema.tasks)
    .where(and(eq(schema.tasks.id, taskId), eq(schema.tasks.projectId, projectId)));

  if (!task) {
    return c.json({ error: "Task not found" }, 404);
  }

  // 2. Requester (user)
  let requester: { id: string; name: string; email: string; image: string | null } | null = null;
  if (task.requesterId) {
    const [u] = await db
      .select({
        id: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
        image: schema.user.image,
      })
      .from(schema.user)
      .where(eq(schema.user.id, task.requesterId));
    if (u) requester = u;
  }

  // 3. Product
  let product: typeof schema.products.$inferSelect | null = null;
  if (task.productId) {
    const [p] = await db
      .select()
      .from(schema.products)
      .where(and(eq(schema.products.id, task.productId), eq(schema.products.projectId, projectId)));
    if (p) product = p;
  }

  // 4. Release
  let release: typeof schema.productReleases.$inferSelect | null = null;
  if (task.releaseId) {
    const [r] = await db
      .select()
      .from(schema.productReleases)
      .where(and(eq(schema.productReleases.id, task.releaseId), eq(schema.productReleases.projectId, projectId)));
    if (r) release = r;
  }

  // 5. Milestone
  let milestone: typeof schema.milestones.$inferSelect | null = null;
  if (task.milestoneId) {
    const [m] = await db
      .select()
      .from(schema.milestones)
      .where(and(eq(schema.milestones.id, task.milestoneId), eq(schema.milestones.projectId, projectId)));
    if (m) milestone = m;
  }

  // 6. Sprint
  let sprint: typeof schema.sprints.$inferSelect | null = null;
  if (task.sprintId) {
    const [s] = await db
      .select()
      .from(schema.sprints)
      .where(and(eq(schema.sprints.id, task.sprintId), eq(schema.sprints.projectId, projectId)));
    if (s) sprint = s;
  }

  // 7. Assignees: Users & Teams
  const userAssignees = await db
    .select({
      id: schema.taskUserAssignees.id,
      userId: schema.taskUserAssignees.userId,
      assignedAt: schema.taskUserAssignees.assignedAt,
      user: {
        id: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
        image: schema.user.image,
      },
    })
    .from(schema.taskUserAssignees)
    .innerJoin(schema.user, eq(schema.taskUserAssignees.userId, schema.user.id))
    .where(and(eq(schema.taskUserAssignees.taskId, taskId), eq(schema.taskUserAssignees.projectId, projectId)));

  const teamAssignees = await db
    .select({
      id: schema.taskTeamAssignees.id,
      teamId: schema.taskTeamAssignees.teamId,
      assignedAt: schema.taskTeamAssignees.assignedAt,
      team: {
        id: schema.workTeams.id,
        name: schema.workTeams.name,
        color: schema.workTeams.color,
        description: schema.workTeams.description,
      },
    })
    .from(schema.taskTeamAssignees)
    .innerJoin(schema.workTeams, eq(schema.taskTeamAssignees.teamId, schema.workTeams.id))
    .where(and(eq(schema.taskTeamAssignees.taskId, taskId), eq(schema.taskTeamAssignees.projectId, projectId)));

  // 8. Dependencies: Blocks & BlockedBy
  const blocksRows = await db
    .select({
      id: schema.taskDependencies.id,
      dependencyType: schema.taskDependencies.dependencyType,
      createdAt: schema.taskDependencies.createdAt,
      targetTask: {
        id: schema.tasks.id,
        title: schema.tasks.title,
        status: schema.tasks.status,
        priority: schema.tasks.priority,
      },
    })
    .from(schema.taskDependencies)
    .innerJoin(schema.tasks, eq(schema.taskDependencies.dependsOnTaskId, schema.tasks.id))
    .where(and(eq(schema.taskDependencies.taskId, taskId), eq(schema.taskDependencies.projectId, projectId)));

  const blockedByRows = await db
    .select({
      id: schema.taskDependencies.id,
      dependencyType: schema.taskDependencies.dependencyType,
      createdAt: schema.taskDependencies.createdAt,
      sourceTask: {
        id: schema.tasks.id,
        title: schema.tasks.title,
        status: schema.tasks.status,
        priority: schema.tasks.priority,
      },
    })
    .from(schema.taskDependencies)
    .innerJoin(schema.tasks, eq(schema.taskDependencies.taskId, schema.tasks.id))
    .where(and(eq(schema.taskDependencies.dependsOnTaskId, taskId), eq(schema.taskDependencies.projectId, projectId)));

  // 9. Versions (RF03, RNF10, RNF27)
  let versions = await db
    .select({
      id: schema.taskVersions.id,
      versionNumber: schema.taskVersions.versionNumber,
      changeSummary: schema.taskVersions.changeSummary,
      snapshot: schema.taskVersions.snapshot,
      createdAt: schema.taskVersions.createdAt,
      changedBy: {
        id: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
        image: schema.user.image,
      },
    })
    .from(schema.taskVersions)
    .leftJoin(schema.user, eq(schema.taskVersions.changedBy, schema.user.id))
    .where(and(eq(schema.taskVersions.taskId, taskId), eq(schema.taskVersions.projectId, projectId)))
    .orderBy(desc(schema.taskVersions.versionNumber));

  // Auto-seed version 1 if versions is empty
  if (versions.length === 0) {
    const userSession = c.get("user") as { id: string; name?: string; email?: string; image?: string } | undefined;
    const authorId = userSession?.id || task.requesterId || null;
    const initialVersionId = crypto.randomUUID();
    const now = new Date();
    await db.insert(schema.taskVersions).values({
      id: initialVersionId,
      projectId,
      taskId,
      versionNumber: 1,
      changedBy: authorId,
      changeSummary: "Initial specification snapshot",
      snapshot: JSON.stringify(task),
      createdAt: now,
    });

    versions = [{
      id: initialVersionId,
      versionNumber: 1,
      changeSummary: "Initial specification snapshot",
      snapshot: JSON.stringify(task),
      createdAt: now,
      changedBy: userSession ? {
        id: userSession.id,
        name: userSession.name || "Workspace Member",
        email: userSession.email || "",
        image: userSession.image || null,
      } : null,
    }];
  }

  // 10. Threaded Comments & @Mentions (RF33, RF34, RF35)
  const comments = await db
    .select({
      id: schema.taskComments.id,
      taskId: schema.taskComments.taskId,
      userId: schema.taskComments.userId,
      parentId: schema.taskComments.parentId,
      content: schema.taskComments.content,
      mentions: schema.taskComments.mentions,
      createdAt: schema.taskComments.createdAt,
      updatedAt: schema.taskComments.updatedAt,
      user: {
        id: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
        image: schema.user.image,
      },
    })
    .from(schema.taskComments)
    .innerJoin(schema.user, eq(schema.taskComments.userId, schema.user.id))
    .where(and(eq(schema.taskComments.taskId, taskId), eq(schema.taskComments.projectId, projectId)))
    .orderBy(asc(schema.taskComments.createdAt));

  return c.json({
    taskId,
    task,
    requester,
    product,
    release,
    milestone,
    sprint,
    assignees: {
      users: userAssignees,
      teams: teamAssignees,
    },
    dependencies: {
      blocks: blocksRows,
      blockedBy: blockedByRows,
    },
    versions,
    comments,
  });
});

// POST /api/traceability/:taskId/versions : Create manual snapshot or restore version
traceabilityRouter.post("/:taskId/versions", async (c) => {
  const taskId = c.req.param("taskId");
  const rawBody = await c.req.json().catch(() => ({}));
  const parseResult = safeParse(createVersionSnapshotSchema, rawBody);

  if (!parseResult.success) {
    return c.json({ error: "Invalid payload", issues: parseResult.issues }, 400);
  }

  const { projectId, changeSummary, restoreFromVersionId } = parseResult.output;
  const currentUser = c.get("user") as { id: string };
  const db = drizzle(c.env.DB);

  // 1. Fetch current task scoped by projectId
  const [task] = await db
    .select()
    .from(schema.tasks)
    .where(and(eq(schema.tasks.id, taskId), eq(schema.tasks.projectId, projectId)));

  if (!task) {
    return c.json({ error: "Task not found" }, 404);
  }

  // 2. Next version number
  const existingVersions = await db
    .select({ versionNumber: schema.taskVersions.versionNumber })
    .from(schema.taskVersions)
    .where(and(eq(schema.taskVersions.taskId, taskId), eq(schema.taskVersions.projectId, projectId)))
    .orderBy(desc(schema.taskVersions.versionNumber))
    .limit(1);

  const nextVersion = (existingVersions[0]?.versionNumber ?? 0) + 1;
  const now = new Date();

  // 3. Restore branch
  if (restoreFromVersionId) {
    const [targetVersion] = await db
      .select()
      .from(schema.taskVersions)
      .where(
        and(
          eq(schema.taskVersions.id, restoreFromVersionId),
          eq(schema.taskVersions.projectId, projectId),
          eq(schema.taskVersions.taskId, taskId)
        )
      );

    if (!targetVersion) {
      return c.json({ error: "Target version snapshot not found" }, 404);
    }

    let restoredData: Record<string, any>;
    try {
      restoredData = JSON.parse(targetVersion.snapshot);
    } catch {
      return c.json({ error: "Invalid snapshot data in target version" }, 500);
    }

    // Update tasks table with restored fields
    await db
      .update(schema.tasks)
      .set({
        title: restoredData.title,
        description: restoredData.description,
        priority: restoredData.priority,
        impact: restoredData.impact,
        effort: restoredData.effort,
        status: restoredData.status,
        userStory: restoredData.userStory,
        acceptanceCriteria: restoredData.acceptanceCriteria,
        category: restoredData.category,
        tags: typeof restoredData.tags === "string" ? restoredData.tags : (Array.isArray(restoredData.tags) ? JSON.stringify(restoredData.tags) : restoredData.tags),
        updatedAt: now,
      })
      .where(and(eq(schema.tasks.id, taskId), eq(schema.tasks.projectId, projectId)));

    const newVersionId = crypto.randomUUID();
    const summary = changeSummary || `Restored from version v${targetVersion.versionNumber}`;

    await db.insert(schema.taskVersions).values({
      id: newVersionId,
      projectId,
      taskId,
      versionNumber: nextVersion,
      changedBy: currentUser.id,
      changeSummary: summary,
      snapshot: targetVersion.snapshot,
      createdAt: now,
    });

    const [updatedTask] = await db
      .select()
      .from(schema.tasks)
      .where(and(eq(schema.tasks.id, taskId), eq(schema.tasks.projectId, projectId)));

    return c.json({
      version: {
        id: newVersionId,
        projectId,
        taskId,
        versionNumber: nextVersion,
        changedBy: currentUser.id,
        changeSummary: summary,
        snapshot: targetVersion.snapshot,
        createdAt: now,
      },
      task: updatedTask,
    }, 201);
  }

  // 4. Manual snapshot branch
  const newVersionId = crypto.randomUUID();
  const summary = changeSummary || "Manual version snapshot";
  const snapshotJson = JSON.stringify(task);

  await db.insert(schema.taskVersions).values({
    id: newVersionId,
    projectId,
    taskId,
    versionNumber: nextVersion,
    changedBy: currentUser.id,
    changeSummary: summary,
    snapshot: snapshotJson,
    createdAt: now,
  });

  return c.json({
    version: {
      id: newVersionId,
      projectId,
      taskId,
      versionNumber: nextVersion,
      changedBy: currentUser.id,
      changeSummary: summary,
      snapshot: snapshotJson,
      createdAt: now,
    },
    task,
  }, 201);
});

// POST /api/traceability/:taskId/comments : Post comment with @mentions
traceabilityRouter.post("/:taskId/comments", async (c) => {
  const taskId = c.req.param("taskId");
  const rawBody = await c.req.json().catch(() => ({}));
  const parseResult = safeParse(createCommentSchema, rawBody);

  if (!parseResult.success) {
    return c.json({ error: "Invalid payload", issues: parseResult.issues }, 400);
  }

  const { projectId, content, parentId, mentions: explicitMentions } = parseResult.output;
  const currentUser = c.get("user") as { id: string; name?: string; email?: string; image?: string };
  const db = drizzle(c.env.DB);

  // Verify task exists and belongs to project
  const [task] = await db
    .select({ id: schema.tasks.id })
    .from(schema.tasks)
    .where(and(eq(schema.tasks.id, taskId), eq(schema.tasks.projectId, projectId)));

  if (!task) {
    return c.json({ error: "Task not found" }, 404);
  }

  // Fetch workspace members to resolve @mention tokens
  const members = await db
    .select({
      id: schema.user.id,
      name: schema.user.name,
      email: schema.user.email,
    })
    .from(schema.projectMembers)
    .innerJoin(schema.user, eq(schema.projectMembers.userId, schema.user.id))
    .where(eq(schema.projectMembers.projectId, projectId));

  const regexMatches = Array.from(content.matchAll(/@([a-zA-Z0-9_.-]+)/g)).map((m) => m[1].toLowerCase());
  const mentionsSet = new Set<string>();

  if (explicitMentions) {
    for (const m of explicitMentions) {
      mentionsSet.add(m);
    }
  }

  for (const token of regexMatches) {
    for (const member of members) {
      const normalizedName = member.name.toLowerCase().replace(/\s+/g, "");
      const emailPrefix = member.email.split("@")[0].toLowerCase();
      if (
        member.id.toLowerCase() === token ||
        normalizedName === token ||
        emailPrefix === token ||
        member.name.toLowerCase().includes(token)
      ) {
        mentionsSet.add(member.id);
      }
    }
  }

  const mentionsList = Array.from(mentionsSet);
  const commentId = crypto.randomUUID();
  const now = new Date();

  await db.insert(schema.taskComments).values({
    id: commentId,
    projectId,
    taskId,
    userId: currentUser.id,
    parentId: parentId || null,
    content,
    mentions: JSON.stringify(mentionsList),
    createdAt: now,
  });

  const commentObj = {
    id: commentId,
    projectId,
    taskId,
    userId: currentUser.id,
    parentId: parentId || null,
    content,
    mentions: JSON.stringify(mentionsList),
    createdAt: now,
    updatedAt: null,
    user: {
      id: currentUser.id,
      name: currentUser.name || "Workspace Member",
      email: currentUser.email || "",
      image: currentUser.image || null,
    },
  };

  return c.json({
    ...commentObj,
    comment: commentObj,
  }, 201);
});

// DELETE /api/traceability/:taskId/comments/:commentId
traceabilityRouter.delete("/:taskId/comments/:commentId", async (c) => {
  const taskId = c.req.param("taskId");
  const commentId = c.req.param("commentId");
  const projectId = c.req.query("projectId");

  if (!projectId) {
    return c.json({ error: "projectId is required" }, 400);
  }

  const db = drizzle(c.env.DB);

  // Delete child comments in thread first
  await db
    .delete(schema.taskComments)
    .where(
      and(
        eq(schema.taskComments.parentId, commentId),
        eq(schema.taskComments.taskId, taskId),
        eq(schema.taskComments.projectId, projectId)
      )
    );

  // Delete target comment
  await db
    .delete(schema.taskComments)
    .where(
      and(
        eq(schema.taskComments.id, commentId),
        eq(schema.taskComments.taskId, taskId),
        eq(schema.taskComments.projectId, projectId)
      )
    );

  return c.json({ success: true });
});


// All external-reference routes use this project membership and task check.
async function canAccessImplementationLinks(db: ReturnType<typeof drizzle>, projectId: string, taskId: string, userId: string) {
  const [member] = await db.select({ id: schema.projectMembers.id }).from(schema.projectMembers)
    .where(and(eq(schema.projectMembers.projectId, projectId), eq(schema.projectMembers.userId, userId)));
  if (!member) return false;
  const [task] = await db.select({ id: schema.tasks.id }).from(schema.tasks)
    .where(and(eq(schema.tasks.projectId, projectId), eq(schema.tasks.id, taskId)));
  return Boolean(task);
}

traceabilityRouter.get("/:taskId/implementation-links", async (c) => {
  const taskId = c.req.param("taskId");
  const projectId = c.req.query("projectId");
  if (!projectId) return c.json({ error: "projectId is required" }, 400);
  const db = drizzle(c.env.DB);
  const user = c.get("user") as { id: string };
  if (!await canAccessImplementationLinks(db, projectId, taskId, user.id)) return c.json({ error: "Task not found" }, 404);
  const links = await db.select().from(schema.taskImplementationLinks)
    .where(and(eq(schema.taskImplementationLinks.projectId, projectId), eq(schema.taskImplementationLinks.taskId, taskId)))
    .orderBy(desc(schema.taskImplementationLinks.createdAt));
  return c.json({ links });
});

traceabilityRouter.post("/:taskId/implementation-links", async (c) => {
  const taskId = c.req.param("taskId");
  const parsed = safeParse(createImplementationLinkSchema, await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: "Invalid implementation reference", issues: parsed.issues }, 400);
  const { projectId, system, identifier, title, url, status } = parsed.output;
  const db = drizzle(c.env.DB);
  const user = c.get("user") as { id: string };
  if (!await canAccessImplementationLinks(db, projectId, taskId, user.id)) return c.json({ error: "Task not found" }, 404);
  const [link] = await db.insert(schema.taskImplementationLinks).values({
    id: crypto.randomUUID(), projectId, taskId, system: system.trim(), identifier: identifier.trim(),
    title: title.trim(), url: new URL(url).href, status: status?.trim() || null,
  }).onConflictDoNothing().returning();
  if (!link) return c.json({ error: "This URL is already linked to the task" }, 409);
  return c.json({ link }, 201);
});

traceabilityRouter.delete("/:taskId/implementation-links/:linkId", async (c) => {
  const { taskId, linkId } = c.req.param();
  const projectId = c.req.query("projectId");
  if (!projectId) return c.json({ error: "projectId is required" }, 400);
  const db = drizzle(c.env.DB);
  const user = c.get("user") as { id: string };
  if (!await canAccessImplementationLinks(db, projectId, taskId, user.id)) return c.json({ error: "Task not found" }, 404);
  const [removed] = await db.delete(schema.taskImplementationLinks)
    .where(and(eq(schema.taskImplementationLinks.projectId, projectId), eq(schema.taskImplementationLinks.taskId, taskId), eq(schema.taskImplementationLinks.id, linkId)))
    .returning({ id: schema.taskImplementationLinks.id });
  if (!removed) return c.json({ error: "Reference not found" }, 404);
  return c.json({ success: true });
});
