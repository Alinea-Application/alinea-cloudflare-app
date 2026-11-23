import * as v from "valibot";

export const createWorkTeamSchema = v.object({
  name: v.string([v.minLength(1, "Team name is required")]),
  description: v.optional(v.string()),
  color: v.optional(v.string()),
  memberIds: v.optional(v.array(v.string())),
});

export type CreateWorkTeamInput = v.Output<typeof createWorkTeamSchema>;

export const addWorkTeamMemberSchema = v.object({
  userId: v.string([v.minLength(1, "User ID is required")]),
});

export type AddWorkTeamMemberInput = v.Output<typeof addWorkTeamMemberSchema>;

export const updateTaskAssigneesSchema = v.object({
  userIds: v.optional(v.array(v.string())),
  teamIds: v.optional(v.array(v.string())),
});

export type UpdateTaskAssigneesInput = v.Output<typeof updateTaskAssigneesSchema>;
