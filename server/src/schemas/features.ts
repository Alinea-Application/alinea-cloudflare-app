import * as v from "valibot";

export const FEATURE_CATEGORIES = [
  "UI/UX",
  "Integration",
  "Reporting",
  "Security",
  "Performance",
  "Mobile",
] as const;

export type FeatureCategory = (typeof FEATURE_CATEGORIES)[number];

export const FEATURE_PRIORITIES = [
  "Critical",
  "High",
  "Medium",
  "Low",
] as const;

export type FeaturePriority = (typeof FEATURE_PRIORITIES)[number];

// Canonical lifecycle values plus legacy aliases still consumed by the UI and existing tests.
export const FEATURE_STATUSES = [
  "Under Review", "Planned", "In Progress", "In Review", "Released",
  "triage", "Trending", "Backlog", "planned", "unprocessed", "To Do",
  "todo", "in_progress", "in_review", "done", "Done",
] as const;

// Schema for feature request creation
const createFeatureBase = v.object({
  id: v.optional(v.string()),
  title: v.string([v.custom((value: string) => value.trim().length > 0, "Title is required")]),
  description: v.optional(v.string()),
  projectId: v.string([v.minLength(1, "projectId is required")]),
  columnId: v.optional(v.string()),
  status: v.optional(v.picklist(FEATURE_STATUSES)),
  taskType: v.optional(v.string()),
  category: v.optional(v.picklist(FEATURE_CATEGORIES), "UI/UX"),
  priority: v.optional(v.picklist(FEATURE_PRIORITIES)),
  impact: v.optional(v.number([v.minValue(1), v.maxValue(5)])),
  effort: v.optional(v.number([v.minValue(1), v.maxValue(5)])),
  userStory: v.optional(v.string()),
  acceptanceCriteria: v.optional(v.string()),
  tags: v.optional(v.union([v.string(), v.array(v.string())])),
  assigneeId: v.optional(v.nullable(v.string())),
  productId: v.optional(v.nullable(v.string())),
  releaseId: v.optional(v.nullable(v.string())),
  milestoneId: v.optional(v.nullable(v.string())),
  sprintId: v.optional(v.nullable(v.string())),
  aiPriorityReason: v.optional(v.nullable(v.string())),
  changeSummary: v.optional(v.string()),
});

export const createFeatureSchema = v.object(createFeatureBase.entries, [
  // Feedback requests need meaningful context. Explicit Kanban drafts keep quick-add compatibility.
  v.custom<v.Output<typeof createFeatureBase>>((input) =>
    Boolean(input.description?.trim()) || Boolean(input.columnId?.trim() && input.status),
    "Description is required for a feature request"),
]);

export type CreateFeatureInput = v.Output<typeof createFeatureSchema>;

// Schema for triage update
export const updateTriageSchema = v.object({
  status: v.optional(v.picklist(FEATURE_STATUSES)),
  columnId: v.optional(v.string()),
  priority: v.optional(v.picklist(FEATURE_PRIORITIES)),
  impact: v.optional(v.number([v.minValue(1), v.maxValue(5)])),
  effort: v.optional(v.number([v.minValue(1), v.maxValue(5)])),
  userStory: v.optional(v.string()),
  acceptanceCriteria: v.optional(v.string()),
  title: v.optional(v.string()),
  description: v.optional(v.string()),
  category: v.optional(v.picklist(FEATURE_CATEGORIES)),
  tags: v.optional(v.union([v.string(), v.array(v.string())])),
  assigneeId: v.optional(v.nullable(v.string())),
  productId: v.optional(v.nullable(v.string())),
  releaseId: v.optional(v.nullable(v.string())),
  milestoneId: v.optional(v.nullable(v.string())),
  sprintId: v.optional(v.nullable(v.string())),
  aiPriorityReason: v.optional(v.nullable(v.string())),
  changeSummary: v.optional(v.string()),
});

export type UpdateTriageInput = v.Output<typeof updateTriageSchema>;

// Schema for priority suggestion (RF14, RNF30, RNF31, RNF32)
export const suggestPrioritySchema = v.object({
  projectId: v.optional(v.string()),
  simulateOffline: v.optional(v.boolean()),
});

export type SuggestPriorityInput = v.Output<typeof suggestPrioritySchema>;

// Schema for story generation options
export const generateStorySchema = v.object({
  projectId: v.optional(v.string()),
  persona: v.optional(v.string()),
  context: v.optional(v.string()),
  format: v.optional(v.string()),
  force: v.optional(v.boolean()),
});

export type GenerateStoryInput = v.Output<typeof generateStorySchema>;

// Schema for lexical duplicate search query
export const searchFeaturesSchema = v.object({
  projectId: v.string([v.minLength(1, "projectId is required")]),
  q: v.string(),
});

export type SearchFeaturesInput = v.Output<typeof searchFeaturesSchema>;
