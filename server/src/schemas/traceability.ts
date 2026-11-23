import * as v from "valibot";

export const createVersionSnapshotSchema = v.object({
  projectId: v.string([v.minLength(1, "projectId is required")]),
  changeSummary: v.optional(v.string()),
  restoreFromVersionId: v.optional(v.string()),
});

export type CreateVersionSnapshotInput = v.Output<typeof createVersionSnapshotSchema>;

export const createCommentSchema = v.object({
  projectId: v.string([v.minLength(1, "projectId is required")]),
  content: v.string([v.minLength(1, "Content is required")]),
  parentId: v.optional(v.nullable(v.string())),
  mentions: v.optional(v.array(v.string())),
});

export type CreateCommentInput = v.Output<typeof createCommentSchema>;
