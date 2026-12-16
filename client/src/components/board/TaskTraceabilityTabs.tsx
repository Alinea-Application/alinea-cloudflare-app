import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  GitMerge,
  History,
  MessageSquare,
  Users,
  User,
  Shield,
  Layers,
  Milestone as MilestoneIcon,
  RotateCcw,
  Camera,
  Trash2,
  CornerDownRight,
  Send,
  AlertCircle,
  CheckCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { ImplementationLinks } from "./ImplementationLinks";
import { TaskAssigneesPicker } from "./TaskAssigneesPicker";
import { toast } from "sonner";

export interface TaskTraceabilityTabsProps {
  projectId: string;
  taskId: string;
  onTaskRestored?: (restoredTask: any) => void;
}

interface AssignedUser {
  id: string;
  userId: string;
  assignedAt?: string | null;
  user: {
    id: string;
    name: string;
    email: string;
    image?: string | null;
  };
}

interface AssignedTeam {
  id: string;
  teamId: string;
  assignedAt?: string | null;
  team: {
    id: string;
    name: string;
    color?: string | null;
    description?: string | null;
  };
}

interface DependencyBlock {
  id: string;
  dependencyType: string;
  createdAt?: string | null;
  targetTask: {
    id: string;
    title: string;
    status: string;
    priority?: string | null;
  };
}

interface DependencyBlockedBy {
  id: string;
  dependencyType: string;
  createdAt?: string | null;
  sourceTask: {
    id: string;
    title: string;
    status: string;
    priority?: string | null;
  };
}

interface TaskVersion {
  id: string;
  versionNumber: number;
  changeSummary: string;
  snapshot: string;
  createdAt: string;
  changedBy: {
    id: string;
    name: string;
    email: string;
    image?: string | null;
  } | null;
}

interface TaskComment {
  id: string;
  taskId: string;
  userId: string;
  parentId: string | null;
  content: string;
  mentions: string;
  createdAt: string;
  updatedAt: string | null;
  user: {
    id: string;
    name: string;
    email: string;
    image?: string | null;
  };
}

interface TraceabilityData {
  taskId: string;
  task: {
    id: string;
    projectId: string;
    title: string;
    description?: string | null;
    status: string;
    category?: string | null;
    priority?: string | null;
    impact?: number | null;
    effort?: number | null;
    userStory?: string | null;
    acceptanceCriteria?: string | null;
    tags?: string | string[] | null;
    productId?: string | null;
    releaseId?: string | null;
    milestoneId?: string | null;
    sprintId?: string | null;
    requesterId?: string | null;
    createdAt?: string | Date;
    updatedAt?: string | Date | null;
  } | null;
  requester: {
    id: string;
    name: string;
    email: string;
    image?: string | null;
  } | null;
  product: {
    id: string;
    name: string;
    key: string;
    description?: string | null;
  } | null;
  release: {
    id: string;
    name: string;
    version: string;
    status: string;
    releaseDate?: string | null;
  } | null;
  milestone: {
    id: string;
    title: string;
    status: string;
    targetDate: string;
    description?: string | null;
  } | null;
  sprint: {
    id: string;
    name: string;
    startDate?: string | null;
    endDate?: string | null;
  } | null;
  assignees: {
    users: AssignedUser[];
    teams: AssignedTeam[];
  };
  dependencies: {
    blocks: DependencyBlock[];
    blockedBy: DependencyBlockedBy[];
  };
  versions: TaskVersion[];
  comments: TaskComment[];
}

export function TaskTraceabilityTabs({
  projectId,
  taskId,
  onTaskRestored,
}: TaskTraceabilityTabsProps) {
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<string>("traceability");
  const [snapshotSummary, setSnapshotSummary] = useState<string>("");
  const [commentContent, setCommentContent] = useState<string>("");
  const [replyParentId, setReplyParentId] = useState<string | null>(null);
  const [replyAuthorName, setReplyAuthorName] = useState<string>("");
  const [expandedVersionId, setExpandedVersionId] = useState<string | null>(null);

  // 1. Fetch complete traceability graph
  const { data, isLoading, error } = useQuery<TraceabilityData>({
    queryKey: ["traceability", projectId, taskId],
    queryFn: async () => {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL || ""}/api/traceability/${taskId}?projectId=${encodeURIComponent(projectId)}`,
        {
          credentials: "include",
          headers: { "Content-Type": "application/json" },
        }
      );
      if (!res.ok) {
        throw new Error("Failed to load traceability details");
      }
      return res.json();
    },
    enabled: !!projectId && !!taskId,
  });

  // 2. Fetch workspace members for @mention pills
  const { data: teamData } = useQuery<{ members: Array<{ id: string; userId: string; name: string; email: string }> }>({
    queryKey: ["team", projectId],
    queryFn: async () => {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL || ""}/api/projects/team/${projectId}`,
        {
          credentials: "include",
          headers: { "Content-Type": "application/json" },
        }
      );
      if (!res.ok) return { members: [] };
      return res.json();
    },
    enabled: !!projectId,
  });

  // 3. Create Version Snapshot Mutation
  const createSnapshotMutation = useMutation({
    mutationFn: async (changeSummary: string) => {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL || ""}/api/traceability/${taskId}/versions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            projectId,
            changeSummary: changeSummary.trim() || "Manual specification snapshot",
          }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create snapshot");
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success("Snapshot created successfully");
      setSnapshotSummary("");
      queryClient.invalidateQueries({ queryKey: ["traceability", projectId, taskId] });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to create snapshot");
    },
  });

  // 4. Restore Version Mutation
  const restoreVersionMutation = useMutation({
    mutationFn: async (versionId: string) => {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL || ""}/api/traceability/${taskId}/versions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            projectId,
            restoreFromVersionId: versionId,
          }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to restore version");
      }
      return res.json();
    },
    onSuccess: (resData) => {
      toast.success(`Task restored to version v${resData.version?.versionNumber ?? ""}`);
      queryClient.invalidateQueries({ queryKey: ["traceability", projectId, taskId] });
      queryClient.invalidateQueries({ queryKey: ["features", projectId] });
      queryClient.invalidateQueries({ queryKey: ["board", projectId] });
      if (resData.task && onTaskRestored) {
        onTaskRestored(resData.task);
      }
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to restore version");
    },
  });

  // 5. Post Comment Mutation
  const postCommentMutation = useMutation({
    mutationFn: async ({ content, parentId }: { content: string; parentId?: string | null }) => {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL || ""}/api/traceability/${taskId}/comments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            projectId,
            content,
            parentId: parentId || null,
          }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to post comment");
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success("Comment added");
      setCommentContent("");
      setReplyParentId(null);
      setReplyAuthorName("");
      queryClient.invalidateQueries({ queryKey: ["traceability", projectId, taskId] });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to post comment");
    },
  });

  // 6. Delete Comment Mutation
  const deleteCommentMutation = useMutation({
    mutationFn: async (commentId: string) => {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL || ""}/api/traceability/${taskId}/comments/${commentId}?projectId=${encodeURIComponent(projectId)}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to delete comment");
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success("Comment deleted");
      queryClient.invalidateQueries({ queryKey: ["traceability", projectId, taskId] });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to delete comment");
    },
  });

  const handleInsertMention = (name: string) => {
    const handle = `@${name.replace(/\s+/g, "")} `;
    setCommentContent((prev) => prev + handle);
  };

  const handleStartReply = (comment: TaskComment) => {
    setReplyParentId(comment.id);
    setReplyAuthorName(comment.user.name || "author");
  };

  const handleCancelReply = () => {
    setReplyParentId(null);
    setReplyAuthorName("");
  };

  const renderCommentText = (text: string) => {
    const tokens = text.split(/(@[a-zA-Z0-9_.-]+)/g);
    return tokens.map((part, idx) => {
      if (part.startsWith("@")) {
        return (
          <span
            key={idx}
            className="text-primary bg-primary-container font-semibold px-1 py-0.5 rounded text-xs inline-block"
          >
            {part}
          </span>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  if (isLoading) {
    return (
      <div className="border border-border rounded-lg bg-surface p-4 space-y-3">
        <Skeleton className="h-9 w-full bg-surface-highest" />
        <Skeleton className="h-28 w-full bg-surface-highest" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="border border-border rounded-lg bg-surface p-4 text-center text-xs text-muted-foreground">
        Unable to load traceability data.
      </div>
    );
  }

  const { task, requester, product, release, milestone, sprint, assignees, dependencies, versions, comments } = data;
  const rootComments = comments.filter((c) => !c.parentId);

  return (
    <div className="border border-border rounded-lg bg-surface p-4 space-y-4">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-4 bg-surface-canvas p-1 rounded-lg border border-border">
          <TabsTrigger value="traceability" className="text-xs flex items-center justify-center gap-1.5">
            <GitMerge className="w-3.5 h-3.5 text-primary" />
            <span className="hidden sm:inline">Traceability</span>
            <span className="sm:hidden">Trace</span>
          </TabsTrigger>
          <TabsTrigger value="assignees" className="text-xs flex items-center justify-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-primary" />
            <span className="hidden sm:inline">Assignees & Deps</span>
            <span className="sm:hidden">Team</span>
            {(assignees.users.length > 0 || assignees.teams.length > 0) && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-primary/20 text-primary font-bold">
                {assignees.users.length + assignees.teams.length}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="versions" className="text-xs flex items-center justify-center gap-1.5">
            <History className="w-3.5 h-3.5 text-primary" />
            <span className="hidden sm:inline">Versions</span>
            <span className="sm:hidden">Audit</span>
            {versions.length > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-surface-highest text-secondary-foreground font-bold">
                {versions.length}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="comments" className="text-xs flex items-center justify-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-primary" />
            <span className="hidden sm:inline">Comments</span>
            <span className="sm:hidden">Chat</span>
            {comments.length > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-primary-container text-primary font-bold">
                {comments.length}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        {/* 1. END-TO-END TRACEABILITY MATRIX (RF32, RNF26) */}
        <TabsContent value="traceability" className="space-y-4 pt-3">
          <ImplementationLinks key={projectId + ":" + taskId} projectId={projectId} taskId={taskId} />
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <GitMerge className="w-4 h-4 text-primary" />
              <span>End-to-End Lifecycle Matrix</span>
            </div>
            <span className="text-[11px] text-muted-foreground">
              Trace ID: <code className="text-foreground font-mono">{task?.id || taskId}</code>
            </span>
          </div>

          {/* Lifecycle Chain Stepper */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
            {/* Origin */}
            <div className="border border-border/70 rounded-md bg-surface-canvas p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                <span>1. Origin</span>
                <User className="w-3.5 h-3.5 text-primary" />
              </div>
              <div className="text-xs font-semibold text-foreground truncate">
                {requester?.name || "Workspace Member"}
              </div>
              <div className="text-[11px] text-muted-foreground truncate">
                {requester?.email || "Direct Feature Request"}
              </div>
              <div className="inline-block px-1.5 py-0.5 rounded text-[10px] bg-primary/10 text-primary font-medium">
                Customer Voice
              </div>
            </div>

            {/* Product & Release */}
            <div className="border border-border/70 rounded-md bg-surface-canvas p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                <span>2. Product & Release</span>
                <Layers className="w-3.5 h-3.5 text-primary" />
              </div>
              <div className="text-xs font-semibold text-foreground truncate">
                {product?.name ? `${product.name} (${product.key})` : "Unassigned Product"}
              </div>
              <div className="text-[11px] text-muted-foreground truncate">
                {release ? `Release v${release.version} (${release.status})` : "No Target Release"}
              </div>
              <div className="inline-block px-1.5 py-0.5 rounded text-[10px] bg-surface-highest text-secondary-foreground font-medium">
                {release?.status || "Planned"}
              </div>
            </div>

            {/* Milestone & Sprint */}
            <div className="border border-border/70 rounded-md bg-surface-canvas p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                <span>3. Delivery</span>
                <MilestoneIcon className="w-3.5 h-3.5 text-primary" />
              </div>
              <div className="text-xs font-semibold text-foreground truncate">
                {milestone?.title || "No Milestone Assigned"}
              </div>
              <div className="text-[11px] text-muted-foreground truncate">
                {sprint?.name ? `Sprint: ${sprint.name}` : "Backlog (No Sprint)"}
              </div>
              <div className="inline-block px-1.5 py-0.5 rounded text-[10px] bg-surface-highest text-secondary-foreground font-medium">
                {milestone?.status || "Upcoming"}
              </div>
            </div>

            {/* Execution & Gates */}
            <div className="border border-border/70 rounded-md bg-surface-canvas p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                <span>4. Execution & DoD</span>
                <Shield className="w-3.5 h-3.5 text-primary" />
              </div>
              <div className="text-xs font-semibold text-foreground">
                Status: <span className="text-primary font-bold">{task?.status || "In Progress"}</span>
              </div>
              <div className="text-[11px] text-muted-foreground">
                Priority: <span className="text-foreground font-medium">{task?.priority || "Medium"}</span>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <span>Impact: {task?.impact ?? 3}/5</span>
                <span>•</span>
                <span>Effort: {task?.effort ?? 3}/5</span>
              </div>
            </div>
          </div>

          {/* Matrix Table Summary */}
          <div className="border border-border/70 rounded-md bg-surface-canvas p-3 space-y-2">
            <div className="text-xs font-semibold text-foreground flex items-center justify-between">
              <span>Traceability Relationships</span>
              <span className="text-[11px] text-muted-foreground">
                {dependencies.blocks.length} blocking • {dependencies.blockedBy.length} blocked by
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              <div className="bg-surface p-2.5 rounded border border-border/50 space-y-1">
                <div className="font-semibold text-foreground flex items-center gap-1">
                  <CheckCircle className="w-3.5 h-3.5 text-primary" />
                  <span>Assigned Resources</span>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {assignees.users.length === 0 && assignees.teams.length === 0 ? (
                    <span>No members or teams assigned</span>
                  ) : (
                    <span>
                      {assignees.users.length} User(s): {assignees.users.map((u) => u.user.name).join(", ")}
                      {assignees.teams.length > 0 && ` | ${assignees.teams.length} Team(s): ${assignees.teams.map((t) => t.team.name).join(", ")}`}
                    </span>
                  )}
                </div>
              </div>

              <div className="bg-surface p-2.5 rounded border border-border/50 space-y-1">
                <div className="font-semibold text-foreground flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 text-primary" />
                  <span>Dependency Gate</span>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {dependencies.blockedBy.length > 0 ? (
                    <span className="text-destructive font-medium">
                      Blocked by: {dependencies.blockedBy.map((d) => d.sourceTask.title).join(", ")}
                    </span>
                  ) : (
                    <span className="text-foreground">No blocking impediments detected</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </TabsContent>

        {/* 2. ASSIGNEES & DEPENDENCIES (RF18, RF25, RF37) */}
        <TabsContent value="assignees" className="space-y-4 pt-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Users className="w-4 h-4 text-primary" />
                <span>Multi-Entity Assignees (Users & Work Teams)</span>
              </div>
              <TaskAssigneesPicker projectId={projectId} taskId={taskId} compact={true} />
            </div>

            {/* Detailed Assignee Lists */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Users */}
              <div className="border border-border rounded-md bg-surface-canvas p-3 space-y-2">
                <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-primary" />
                  <span>Assigned Members ({assignees.users.length})</span>
                </div>
                {assignees.users.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No individual members assigned.</p>
                ) : (
                  <div className="space-y-1.5">
                    {assignees.users.map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between bg-surface px-2.5 py-1.5 rounded border border-border/60 text-xs"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <div className="w-5 h-5 rounded-full bg-primary/10 text-primary font-bold text-[10px] flex items-center justify-center shrink-0">
                            {u.user.name.charAt(0).toUpperCase()}
                          </div>
                          <span className="font-medium text-foreground truncate">{u.user.name}</span>
                          <span className="text-muted-foreground text-[11px] truncate">({u.user.email})</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Work Teams */}
              <div className="border border-border rounded-md bg-surface-canvas p-3 space-y-2">
                <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-primary" />
                  <span>Assigned Work Teams ({assignees.teams.length})</span>
                </div>
                {assignees.teams.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No work teams assigned.</p>
                ) : (
                  <div className="space-y-1.5">
                    {assignees.teams.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between bg-surface px-2.5 py-1.5 rounded border border-border/60 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-primary" />
                          <span className="font-semibold text-foreground">{t.team.name}</span>
                        </div>
                        {t.team.description && (
                          <span className="text-muted-foreground text-[11px] truncate max-w-[140px]">
                            {t.team.description}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Dependencies Graph Section */}
          <div className="border border-border rounded-md bg-surface-canvas p-3 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <CornerDownRight className="w-4 h-4 text-primary" />
              <span>Cross-Task Dependencies</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {/* Blocks */}
              <div className="space-y-1.5">
                <span className="font-semibold text-foreground block">
                  Blocks Following Tasks ({dependencies.blocks.length}):
                </span>
                {dependencies.blocks.length === 0 ? (
                  <p className="text-muted-foreground text-[11px]">Does not block any other tasks.</p>
                ) : (
                  <div className="space-y-1">
                    {dependencies.blocks.map((b) => (
                      <div
                        key={b.id}
                        className="flex items-center justify-between bg-surface p-2 rounded border border-border/50"
                      >
                        <span className="font-medium text-foreground truncate">{b.targetTask.title}</span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-surface-highest text-secondary-foreground font-medium shrink-0 ml-2">
                          {b.targetTask.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Blocked By */}
              <div className="space-y-1.5">
                <span className="font-semibold text-foreground block">
                  Blocked By Tasks ({dependencies.blockedBy.length}):
                </span>
                {dependencies.blockedBy.length === 0 ? (
                  <p className="text-muted-foreground text-[11px]">Not blocked by any tasks.</p>
                ) : (
                  <div className="space-y-1">
                    {dependencies.blockedBy.map((b) => (
                      <div
                        key={b.id}
                        className="flex items-center justify-between bg-surface p-2 rounded border border-destructive/30"
                      >
                        <span className="font-medium text-destructive truncate">{b.sourceTask.title}</span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-destructive/10 text-destructive font-medium shrink-0 ml-2">
                          {b.sourceTask.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </TabsContent>

        {/* 3. VERSION HISTORY & AUDIT TRAIL (RF03, RNF10, RNF27) */}
        <TabsContent value="versions" className="space-y-4 pt-3">
          {/* Create Manual Version Snapshot */}
          <div className="border border-border rounded-md bg-surface-canvas p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-primary" />
                <span>Create Version Snapshot</span>
              </span>
              <span className="text-[11px] text-muted-foreground">Immutable Audit Trail</span>
            </div>
            <div className="flex items-center gap-2">
              <Input
                value={snapshotSummary}
                onChange={(e) => setSnapshotSummary(e.target.value)}
                placeholder="Optional change summary (e.g. 'Updated DoD and revised impact score')"
                className="h-8 text-xs bg-surface"
              />
              <Button
                size="sm"
                onClick={() => createSnapshotMutation.mutate(snapshotSummary)}
                disabled={createSnapshotMutation.isPending}
                className="h-8 text-xs shrink-0 font-medium"
              >
                <Camera className="w-3.5 h-3.5 mr-1" />
                {createSnapshotMutation.isPending ? "Saving..." : "Save Snapshot"}
              </Button>
            </div>
          </div>

          {/* Version History List */}
          <div className="space-y-2.5">
            {versions.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2 text-center">No version snapshots recorded yet.</p>
            ) : (
              versions.map((ver) => {
                let parsedSnapshot: Record<string, any> = {};
                try {
                  parsedSnapshot = JSON.parse(ver.snapshot);
                } catch {
                  // ignore parse error
                }
                const isExpanded = expandedVersionId === ver.id;

                return (
                  <div
                    key={ver.id}
                    className="border border-border/80 rounded-md bg-surface-canvas p-3 space-y-2 transition-colors hover:border-border"
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded text-xs font-bold bg-primary text-primary-foreground">
                          v{ver.versionNumber}
                        </span>
                        <span className="text-xs font-semibold text-foreground">
                          {ver.changeSummary || "Specification snapshot"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setExpandedVersionId(isExpanded ? null : ver.id)}
                          className="h-7 text-[11px] text-secondary-foreground"
                        >
                          {isExpanded ? "Hide Details" : "View Snapshot"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => restoreVersionMutation.mutate(ver.id)}
                          disabled={restoreVersionMutation.isPending}
                          className="h-7 text-[11px] text-primary border-primary/30 hover:bg-primary/10 flex items-center gap-1 font-medium"
                          title="Restore task fields to this version"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Restore
                        </Button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      <span>{new Date(ver.createdAt).toLocaleString()}</span>
                      <span>•</span>
                      <span>By: {ver.changedBy?.name || "Workspace Member"}</span>
                    </div>

                    {isExpanded && (
                      <div className="bg-surface p-2.5 rounded border border-border/60 text-xs space-y-2 mt-1">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                          <div>
                            <span className="text-muted-foreground block">Status</span>
                            <span className="font-semibold text-foreground">{parsedSnapshot.status || "N/A"}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block">Priority</span>
                            <span className="font-semibold text-foreground">{parsedSnapshot.priority || "Medium"}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block">Impact / Effort</span>
                            <span className="font-semibold text-foreground">
                              {parsedSnapshot.impact ?? 3} / {parsedSnapshot.effort ?? 3}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block">Category</span>
                            <span className="font-semibold text-foreground">{parsedSnapshot.category || "UI/UX"}</span>
                          </div>
                        </div>
                        {parsedSnapshot.userStory && (
                          <div className="text-[11px]">
                            <span className="text-muted-foreground block font-medium">User Story:</span>
                            <span className="text-foreground leading-relaxed">{parsedSnapshot.userStory}</span>
                          </div>
                        )}
                        {parsedSnapshot.acceptanceCriteria && (
                          <div className="text-[11px]">
                            <span className="text-muted-foreground block font-medium">Acceptance Criteria:</span>
                            <pre className="text-foreground font-mono text-[10px] whitespace-pre-wrap bg-surface-canvas p-1.5 rounded">
                              {parsedSnapshot.acceptanceCriteria}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </TabsContent>

        {/* 4. THREADED COMMENTS & @MENTIONS (RF33, RF34, RF35) */}
        <TabsContent value="comments" className="space-y-4 pt-3">
          {/* Quick Mention Helper Pills */}
          {teamData?.members && teamData.members.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span className="font-semibold text-[11px] uppercase tracking-wider">Mention:</span>
              {teamData.members.slice(0, 8).map((m) => (
                <Button
                  key={m.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleInsertMention(m.name)}
                  className="h-5 px-2 text-[11px] rounded-full border-border bg-surface hover:bg-surface-highest text-secondary-foreground"
                >
                  @{m.name.split(" ")[0]}
                </Button>
              ))}
            </div>
          )}

          {/* Comment Form */}
          <div className="border border-border rounded-md bg-surface-canvas p-3 space-y-2">
            {replyParentId && (
              <div className="flex items-center justify-between text-xs bg-primary/10 text-primary px-2 py-1 rounded">
                <span>Replying to {replyAuthorName}...</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleCancelReply}
                  className="h-5 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                >
                  Cancel
                </Button>
              </div>
            )}
            <Textarea
              value={commentContent}
              onChange={(e) => setCommentContent(e.target.value)}
              placeholder="Write a comment... Type @name to mention a teammate."
              className="text-xs bg-surface min-h-[68px] resize-y"
            />
            <div className="flex justify-end">
              <Button
                size="sm"
                onClick={() =>
                  postCommentMutation.mutate({
                    content: commentContent,
                    parentId: replyParentId,
                  })
                }
                disabled={!commentContent.trim() || postCommentMutation.isPending}
                className="h-8 text-xs font-medium"
              >
                <Send className="w-3.5 h-3.5 mr-1.5" />
                {postCommentMutation.isPending ? "Posting..." : replyParentId ? "Post Reply" : "Post Comment"}
              </Button>
            </div>
          </div>

          {/* Comments List */}
          <div className="space-y-3">
            {rootComments.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2 text-center">
                No comments yet. Start the conversation with your team!
              </p>
            ) : (
              rootComments.map((root) => {
                const childReplies = comments.filter((c) => c.parentId === root.id);

                return (
                  <div key={root.id} className="border border-border/70 rounded-md bg-surface-canvas p-3 space-y-2">
                    {/* Root comment header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                          {root.user.name ? root.user.name.charAt(0).toUpperCase() : "U"}
                        </div>
                        <div>
                          <span className="text-xs font-semibold text-foreground">{root.user.name}</span>
                          <span className="text-[11px] text-muted-foreground ml-2">
                            {new Date(root.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleStartReply(root)}
                          className="h-6 text-[11px] px-2 text-secondary-foreground hover:text-foreground"
                        >
                          Reply
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => deleteCommentMutation.mutate(root.id)}
                          className="h-6 w-6 text-muted-foreground hover:text-destructive"
                          title="Delete comment"
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>

                    {/* Root comment content */}
                    <div className="text-xs text-foreground leading-relaxed pl-8 break-words">
                      {renderCommentText(root.content)}
                    </div>

                    {/* Child replies */}
                    {childReplies.length > 0 && (
                      <div className="ml-8 border-l-2 border-border pl-3 space-y-2.5 pt-1">
                        {childReplies.map((reply) => (
                          <div key={reply.id} className="bg-surface p-2.5 rounded border border-border/50 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <div className="w-5 h-5 rounded-full bg-surface-highest text-secondary-foreground font-semibold text-[10px] flex items-center justify-center shrink-0">
                                  {reply.user.name ? reply.user.name.charAt(0).toUpperCase() : "U"}
                                </div>
                                <span className="text-xs font-semibold text-foreground">{reply.user.name}</span>
                                <span className="text-[10px] text-muted-foreground ml-1">
                                  {new Date(reply.createdAt).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                              </div>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => deleteCommentMutation.mutate(reply.id)}
                                className="h-5 w-5 text-muted-foreground hover:text-destructive"
                                title="Delete reply"
                              >
                                <Trash2 className="w-3 h-3" />
                              </Button>
                            </div>
                            <div className="text-xs text-foreground leading-relaxed pl-6.5 break-words">
                              {renderCommentText(reply.content)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
