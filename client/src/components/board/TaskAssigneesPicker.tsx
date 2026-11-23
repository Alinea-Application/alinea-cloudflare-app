import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Users, User, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuGroup,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";

export interface TaskAssigneesPickerProps {
  projectId: string;
  taskId: string;
  compact?: boolean;
}

interface WorkspaceMember {
  id: string;
  userId: string;
  name: string;
  email: string;
  image?: string | null;
  role: string;
}

interface WorkTeamMember {
  id: string;
  teamId: string;
  userId: string;
  name: string;
  email: string;
  image?: string | null;
}

interface WorkTeam {
  id: string;
  projectId: string;
  name: string;
  description?: string;
  color?: string;
  members: WorkTeamMember[];
}

interface AssignedUser {
  id: string;
  userId: string;
  name: string;
  email: string;
  image?: string | null;
}

interface AssignedTeam {
  id: string;
  teamId: string;
  name: string;
  description?: string;
  color?: string;
}

interface AssigneesData {
  users: AssignedUser[];
  teams: AssignedTeam[];
}

export function TaskAssigneesPicker({
  projectId,
  taskId,
  compact = false,
}: TaskAssigneesPickerProps) {
  const queryClient = useQueryClient();

  // 1. Fetch workspace members
  const { data: teamData } = useQuery<{ members: WorkspaceMember[] }>({
    queryKey: ["team", projectId],
    queryFn: async () => {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL || ""}/api/projects/team/${projectId}`,
        { credentials: "include" }
      );
      if (!res.ok) {
        throw new Error("Failed to load workspace members");
      }
      return res.json();
    },
    enabled: !!projectId,
  });

  // 2. Fetch work teams
  const { data: groupsData } = useQuery<{ groups: WorkTeam[] }>({
    queryKey: ["work-teams", projectId],
    queryFn: async () => {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL || ""}/api/projects/team/${projectId}/groups`,
        { credentials: "include" }
      );
      if (!res.ok) {
        throw new Error("Failed to load work teams");
      }
      return res.json();
    },
    enabled: !!projectId,
  });

  // 3. Fetch current task assignees
  const { data: assigneesData, isLoading } = useQuery<AssigneesData>({
    queryKey: ["task-assignees", projectId, taskId],
    queryFn: async () => {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL || ""}/api/projects/team/${projectId}/tasks/${taskId}/assignees`,
        { credentials: "include" }
      );
      if (!res.ok) {
        throw new Error("Failed to load task assignees");
      }
      return res.json();
    },
    enabled: !!projectId && !!taskId,
  });

  const assignedUsers = assigneesData?.users || [];
  const assignedTeams = assigneesData?.teams || [];
  const assignedUserIds = assignedUsers.map((u) => u.userId);
  const assignedTeamIds = assignedTeams.map((t) => t.teamId);

  const members = teamData?.members || [];
  const groups = groupsData?.groups || [];

  // Mutation to update task assignees
  const mutation = useMutation({
    mutationFn: async ({
      userIds,
      teamIds,
    }: {
      userIds: string[];
      teamIds: string[];
    }) => {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL || ""}/api/projects/team/${projectId}/tasks/${taskId}/assignees`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ userIds, teamIds }),
        }
      );
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to update assignees");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["task-assignees", projectId, taskId],
      });
      queryClient.invalidateQueries({
        queryKey: ["traceability", taskId],
      });
      queryClient.invalidateQueries({
        queryKey: ["features", projectId],
      });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const toggleUser = (userId: string) => {
    const nextUserIds = assignedUserIds.includes(userId)
      ? assignedUserIds.filter((id) => id !== userId)
      : [...assignedUserIds, userId];
    mutation.mutate({ userIds: nextUserIds, teamIds: assignedTeamIds });
  };

  const toggleTeam = (teamId: string) => {
    const nextTeamIds = assignedTeamIds.includes(teamId)
      ? assignedTeamIds.filter((id) => id !== teamId)
      : [...assignedTeamIds, teamId];
    mutation.mutate({ userIds: assignedUserIds, teamIds: nextTeamIds });
  };

  const hasAssignees = assignedUsers.length > 0 || assignedTeams.length > 0;

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      {/* Assignees badges display */}
      <div
        data-testid="task-assignees-display"
        className="flex flex-wrap items-center gap-1.5"
      >
        {isLoading ? (
          <span className="text-muted-foreground text-xs">Loading...</span>
        ) : !hasAssignees ? (
          <span className="text-muted-foreground text-xs italic">
            Unassigned
          </span>
        ) : (
          <>
            {/* Work Team Badges */}
            {assignedTeams.map((team) => (
              <span
                key={team.teamId}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-primary/10 text-primary border border-primary/30"
              >
                <Users className="w-3 h-3 text-primary shrink-0" />
                <span className="truncate max-w-[120px]">{team.name}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-4 w-4 p-0 text-primary hover:bg-primary/20 hover:text-primary rounded-full ml-0.5"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleTeam(team.teamId);
                  }}
                  aria-label={`Remove team ${team.name}`}
                >
                  <X className="w-2.5 h-2.5" />
                </Button>
              </span>
            ))}

            {/* User Badges */}
            {assignedUsers.map((u) => (
              <span
                key={u.userId}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-surface-highest text-foreground border border-border"
              >
                <span className="w-3.5 h-3.5 rounded-full bg-primary/20 text-primary flex items-center justify-center text-[9px] font-bold shrink-0">
                  {u.name?.charAt(0).toUpperCase() || "?"}
                </span>
                <span className="truncate max-w-[100px]">{u.name}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-4 w-4 p-0 text-muted-foreground hover:bg-surface-canvas hover:text-foreground rounded-full ml-0.5"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleUser(u.userId);
                  }}
                  aria-label={`Remove assignee ${u.name}`}
                >
                  <X className="w-2.5 h-2.5" />
                </Button>
              </span>
            ))}
          </>
        )}
      </div>

      {/* Dropdown Menu to toggle assignees */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className={
              compact
                ? "h-6 px-1.5 text-xs text-secondary-foreground hover:text-foreground"
                : "h-7 px-2 text-xs text-secondary-foreground hover:text-foreground gap-1"
            }
            disabled={mutation.isPending}
          >
            <Plus className="w-3 h-3" />
            {!compact && <span>Assign</span>}
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="start"
          className="w-56 max-h-80 overflow-y-auto bg-surface border-border text-foreground p-1 z-50"
        >
          {/* Work Teams Group */}
          <DropdownMenuGroup>
            <DropdownMenuLabel className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground px-2 py-1">
              <Users className="w-3.5 h-3.5" />
              <span>Work Teams (Squads)</span>
            </DropdownMenuLabel>
            {groups.length === 0 ? (
              <div className="px-2 py-1.5 text-xs text-muted-foreground italic">
                No work teams created
              </div>
            ) : (
              groups.map((group) => {
                const isChecked = assignedTeamIds.includes(group.id);
                return (
                  <DropdownMenuCheckboxItem
                    key={group.id}
                    checked={isChecked}
                    onSelect={(e) => e.preventDefault()}
                    onCheckedChange={() => toggleTeam(group.id)}
                    className="text-xs cursor-pointer focus:bg-surface-highest focus:text-foreground"
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-medium text-foreground">
                        {group.name}
                      </span>
                      <span className="text-[10px] text-muted-foreground ml-2">
                        {group.members?.length || 0} mbrs
                      </span>
                    </div>
                  </DropdownMenuCheckboxItem>
                );
              })
            )}
          </DropdownMenuGroup>

          <DropdownMenuSeparator className="my-1 border-border" />

          {/* Members Group */}
          <DropdownMenuGroup>
            <DropdownMenuLabel className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground px-2 py-1">
              <User className="w-3.5 h-3.5" />
              <span>People</span>
            </DropdownMenuLabel>
            {members.length === 0 ? (
              <div className="px-2 py-1.5 text-xs text-muted-foreground italic">
                No members found
              </div>
            ) : (
              members.map((member) => {
                const isChecked = assignedUserIds.includes(member.userId);
                return (
                  <DropdownMenuCheckboxItem
                    key={member.userId}
                    checked={isChecked}
                    onSelect={(e) => e.preventDefault()}
                    onCheckedChange={() => toggleUser(member.userId)}
                    className="text-xs cursor-pointer focus:bg-surface-highest focus:text-foreground"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-4 h-4 rounded-full bg-primary/20 text-primary flex items-center justify-center text-[9px] font-bold shrink-0">
                        {member.name?.charAt(0).toUpperCase() || "?"}
                      </span>
                      <span className="truncate text-foreground">
                        {member.name}
                      </span>
                    </div>
                  </DropdownMenuCheckboxItem>
                );
              })
            )}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
