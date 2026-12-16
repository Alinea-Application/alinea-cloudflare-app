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

const requiredText = (limit: number) => v.string([
  v.custom((value: string) => value.trim().length > 0, "Required"),
  v.maxLength(limit),
]);

export const createImplementationLinkSchema = v.object({
  projectId: requiredText(200),
  system: requiredText(100),
  identifier: requiredText(200),
  title: requiredText(300),
  url: v.string([
    v.maxLength(2048),
    v.custom((value: string) => {
      try {
        const url = new URL(value);
        return (url.protocol === "https:" || url.protocol === "http:") && !!url.hostname && !url.username && !url.password;
      } catch {
        return false;
      }
    }, "Use a valid HTTP or HTTPS URL without credentials"),
  ]),
  status: v.optional(v.string([v.maxLength(100)])),
});
