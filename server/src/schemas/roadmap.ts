import * as v from "valibot";

export const RELEASE_STATUSES = ["planned", "in_progress", "released"] as const;
export type ReleaseStatus = (typeof RELEASE_STATUSES)[number];

export const MILESTONE_STATUSES = ["upcoming", "achieved", "at_risk"] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

export const DEPENDENCY_TYPES = ["blocks", "relates_to"] as const;
export type DependencyType = (typeof DEPENDENCY_TYPES)[number];

// Schema for product creation
export const createProductSchema = v.object({
  projectId: v.string([v.minLength(1, "projectId is required")]),
  name: v.string([v.minLength(1, "Product name is required")]),
  key: v.string([v.minLength(1, "Product key is required")]),
  description: v.optional(v.string()),
});

export type CreateProductInput = v.Output<typeof createProductSchema>;

// Schema for release creation
export const createReleaseSchema = v.object({
  projectId: v.string([v.minLength(1, "projectId is required")]),
  productId: v.string([v.minLength(1, "productId is required")]),
  version: v.string([v.minLength(1, "version is required")]),
  name: v.string([v.minLength(1, "name is required")]),
  status: v.optional(v.picklist(RELEASE_STATUSES), "planned"),
  releaseDate: v.optional(v.union([v.string(), v.number()])),
  notes: v.optional(v.string()),
});

export type CreateReleaseInput = v.Output<typeof createReleaseSchema>;

// Schema for release update
export const updateReleaseSchema = v.object({
  projectId: v.string([v.minLength(1, "projectId is required")]),
  version: v.optional(v.string()),
  name: v.optional(v.string()),
  status: v.optional(v.picklist(RELEASE_STATUSES)),
  releaseDate: v.optional(v.nullable(v.union([v.string(), v.number()]))),
  notes: v.optional(v.string()),
  taskIds: v.optional(v.array(v.string())),
});

export type UpdateReleaseInput = v.Output<typeof updateReleaseSchema>;

// Schema for milestone creation
export const createMilestoneSchema = v.object({
  projectId: v.string([v.minLength(1, "projectId is required")]),
  productId: v.optional(v.nullable(v.string())),
  title: v.string([v.minLength(1, "title is required")]),
  description: v.optional(v.string()),
  targetDate: v.union([v.string(), v.number()]),
  status: v.optional(v.picklist(MILESTONE_STATUSES), "upcoming"),
});

export type CreateMilestoneInput = v.Output<typeof createMilestoneSchema>;

// Schema for milestone update
export const updateMilestoneSchema = v.object({
  projectId: v.string([v.minLength(1, "projectId is required")]),
  title: v.optional(v.string()),
  description: v.optional(v.string()),
  targetDate: v.optional(v.union([v.string(), v.number()])),
  status: v.optional(v.picklist(MILESTONE_STATUSES)),
  taskIds: v.optional(v.array(v.string())),
});

export type UpdateMilestoneInput = v.Output<typeof updateMilestoneSchema>;

// Schema for dependency creation
export const createDependencySchema = v.object({
  projectId: v.string([v.minLength(1, "projectId is required")]),
  taskId: v.string([v.minLength(1, "taskId is required")]),
  dependsOnTaskId: v.string([v.minLength(1, "dependsOnTaskId is required")]),
  dependencyType: v.optional(v.picklist(DEPENDENCY_TYPES), "blocks"),
});

export type CreateDependencyInput = v.Output<typeof createDependencySchema>;

// Schema for sprint backlog assignment
export const assignSprintBacklogSchema = v.object({
  projectId: v.string([v.minLength(1, "projectId is required")]),
  taskId: v.string([v.minLength(1, "taskId is required")]),
  sprintId: v.nullable(v.string()),
  productId: v.optional(v.nullable(v.string())),
  releaseId: v.optional(v.nullable(v.string())),
  milestoneId: v.optional(v.nullable(v.string())),
});

export type AssignSprintBacklogInput = v.Output<typeof assignSprintBacklogSchema>;
