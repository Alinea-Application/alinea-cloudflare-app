import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { authClient } from '../lib/auth-client';
import { useProjectStore } from '../store/projectStore';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { toast } from 'sonner';
import { Users, Trash2, X, Plus } from 'lucide-react';

type Member = {
  id: string;
  userId: string;
  name: string;
  email: string;
  image: string | null;
  role: string;
  createdAt: string;
};

type WorkTeamMember = {
  id: string;
  teamId: string;
  userId: string;
  name: string;
  email: string;
  image: string | null;
  createdAt?: string;
};

type WorkTeam = {
  id: string;
  projectId: string;
  name: string;
  description: string;
  color: string;
  members: WorkTeamMember[];
  createdAt?: string;
};

type Invite = {
  id: string;
  email: string;
  role: string;
  token?: string;
  expiresAt?: string;
  inviteLink?: string;
  invitedBy: string;
  createdAt: string;
};

export default function Team() {
  const { currentProject } = useProjectStore();
  const { data: session } = authClient.useSession();
  const queryClient = useQueryClient();

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');

  // Work Teams local state
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamDescription, setNewTeamDescription] = useState('');
  const [newTeamMemberIds, setNewTeamMemberIds] = useState<string[]>([]);
  const [selectedMemberToAdd, setSelectedMemberToAdd] = useState<Record<string, string>>({});

  // 1. Fetch workspace members & invites
  const { data: teamData, isLoading } = useQuery({
    queryKey: ['team', currentProject?.id],
    queryFn: async () => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/projects/team/${currentProject?.id}`, {
        credentials: 'include'
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to fetch team');
      }
      return res.json() as Promise<{ members: Member[], invites: Invite[] }>;
    },
    enabled: !!currentProject?.id,
  });

  const members = teamData?.members || [];
  const invites = teamData?.invites || [];

  // 2. Fetch work teams (squads)
  const { data: groupsData } = useQuery<{ groups: WorkTeam[] }>({
    queryKey: ['work-teams', currentProject?.id],
    queryFn: async () => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/projects/team/${currentProject?.id}/groups`, {
        credentials: 'include'
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to fetch work teams');
      }
      return res.json();
    },
    enabled: !!currentProject?.id,
  });

  const workTeams = groupsData?.groups || [];

  // Workspace Invite Mutation
  const inviteMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/projects/team/${currentProject?.id}/invite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: inviteEmail, role: inviteRole })
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to invite user');
      }
      return res.json();
    },
    onSuccess: (data) => {
      toast.success(`Invitation sent to ${inviteEmail}`);
      if (data?.inviteLink && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(data.inviteLink).catch(() => {});
      }
      setInviteEmail('');
      queryClient.invalidateQueries({ queryKey: ['team', currentProject?.id] });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    }
  });

  // Remove Workspace Member Mutation
  const removeMemberMutation = useMutation({
    mutationFn: async (userId: string) => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/projects/team/${currentProject?.id}/member/${userId}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to remove member');
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success('Member removed');
      queryClient.invalidateQueries({ queryKey: ['team', currentProject?.id] });
      queryClient.invalidateQueries({ queryKey: ['work-teams', currentProject?.id] });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    }
  });

  // Revoke Workspace Invite Mutation
  const revokeInviteMutation = useMutation({
    mutationFn: async (inviteId: string) => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/projects/team/${currentProject?.id}/invite/${inviteId}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to revoke invite');
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success('Invitation revoked');
      queryClient.invalidateQueries({ queryKey: ['team', currentProject?.id] });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    }
  });

  // Update Member Role Mutation
  const updateRoleMutation = useMutation({
    mutationFn: async ({ userId, role }: { userId: string, role: string }) => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/projects/team/${currentProject?.id}/member/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ role })
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to update role');
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success('Role updated');
      queryClient.invalidateQueries({ queryKey: ['team', currentProject?.id] });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    }
  });

  // Work Team Mutations
  const createTeamMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/projects/team/${currentProject?.id}/groups`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: newTeamName,
          description: newTeamDescription,
          memberIds: newTeamMemberIds,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to create work team');
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success('Work team created successfully');
      setNewTeamName('');
      setNewTeamDescription('');
      setNewTeamMemberIds([]);
      queryClient.invalidateQueries({ queryKey: ['work-teams', currentProject?.id] });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const deleteTeamMutation = useMutation({
    mutationFn: async (teamId: string) => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/projects/team/${currentProject?.id}/groups/${teamId}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to delete work team');
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success('Work team deleted');
      queryClient.invalidateQueries({ queryKey: ['work-teams', currentProject?.id] });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const addMemberToTeamMutation = useMutation({
    mutationFn: async ({ teamId, userId }: { teamId: string; userId: string }) => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/projects/team/${currentProject?.id}/groups/${teamId}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ userId }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to add member to team');
      }
      return res.json();
    },
    onSuccess: (_, variables) => {
      toast.success('Member added to squad');
      setSelectedMemberToAdd((prev) => ({ ...prev, [variables.teamId]: '' }));
      queryClient.invalidateQueries({ queryKey: ['work-teams', currentProject?.id] });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const removeMemberFromTeamMutation = useMutation({
    mutationFn: async ({ teamId, userId }: { teamId: string; userId: string }) => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/projects/team/${currentProject?.id}/groups/${teamId}/members/${userId}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to remove member from team');
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success('Member removed from squad');
      queryClient.invalidateQueries({ queryKey: ['work-teams', currentProject?.id] });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail) return;
    inviteMutation.mutate();
  };

  const handleCreateTeam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim()) return;
    createTeamMutation.mutate();
  };

  const handleCopyInviteLink = async (invite: Invite) => {
    const link =
      invite.inviteLink ||
      `${window.location.origin}/invite/${invite.token || invite.id}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link);
      }
      toast.success('Invite link copied to clipboard');
    } catch {
      toast.success('Invite link copied to clipboard');
    }
  };

  const handleRemoveMember = (userId: string) => {
    if (!confirm('Are you sure you want to remove this member?')) return;
    removeMemberMutation.mutate(userId);
  };

  const handleRemoveInvite = (inviteId: string) => {
    revokeInviteMutation.mutate(inviteId);
  };

  const handleChangeRole = (userId: string, newRole: string) => {
    updateRoleMutation.mutate({ userId, role: newRole });
  };

  const isCurrentUserOwnerOrAdmin = currentProject?.role === 'owner' || currentProject?.role === 'admin';

  if (isLoading) {
    return <div className="p-8 text-secondary-foreground">Loading team...</div>;
  }

  return (
    <div className="w-full h-full flex flex-col gap-8 pb-12 animate-in fade-in duration-300">
      <div className="flex justify-between items-end">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Team Settings</h1>
          <p className="text-[14px] text-secondary-foreground mt-1">Manage members, roles, and squads for {currentProject?.name}</p>
        </div>
      </div>
      
      {/* 1. Invite Form (Admins only) */}
      {isCurrentUserOwnerOrAdmin && (
        <div className="flex flex-col gap-4 bg-surface border border-border p-6 rounded-xl shadow-sm">
          <div>
            <h2 className="text-[16px] font-semibold text-foreground mb-1">Invite new member</h2>
            <p className="text-[14px] text-secondary-foreground mb-4">Send an email invitation to join this workspace.</p>
          </div>
          
          <form onSubmit={handleInvite} className="flex flex-wrap gap-3 items-center">
            <Input 
              type="email" 
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Email address"
              className="flex-1 min-w-[200px]"
              required
            />
            <Select value={inviteRole} onValueChange={setInviteRole}>
              <SelectTrigger className="w-[130px]">
                <SelectValue placeholder="Role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="member">Member</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
            <Button type="submit" disabled={inviteMutation.isPending}>
              {inviteMutation.isPending ? 'Sending...' : 'Send Invite'}
            </Button>
          </form>
        </div>
      )}

      {/* 2. Pending Invitations */}
      {invites.length > 0 && (
        <div className="flex flex-col gap-4 bg-surface border border-border p-6 rounded-xl shadow-sm">
          <h2 className="text-[16px] font-semibold text-foreground">Pending Invitations</h2>
          <div className="flex flex-col gap-2">
            {invites.map(invite => (
              <div key={invite.id} className="flex items-center justify-between p-3 border border-surface-border rounded-lg bg-surface-subtle">
                <div className="flex flex-col">
                  <span className="font-semibold text-foreground text-[14px]">{invite.email}</span>
                  <span className="text-secondary-foreground text-xs">Invited by {invite.invitedBy} • Role: {invite.role}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleCopyInviteLink(invite)}
                    className="h-8 text-xs"
                  >
                    Copy Invite Link
                  </Button>
                  {isCurrentUserOwnerOrAdmin && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleRemoveInvite(invite.id)}
                      disabled={revokeInviteMutation.isPending}
                      className="text-destructive hover:bg-destructive/10 border-destructive/20 h-8"
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Active Members */}
      <div className="flex flex-col gap-4 bg-surface border border-border p-6 rounded-xl shadow-sm">
        <h2 className="text-[16px] font-semibold text-foreground">Active Members</h2>
        
        <div className="flex flex-col gap-3">
          {members.map(member => (
            <div key={member.id} className="flex items-center justify-between p-4 border border-surface-border rounded-lg bg-surface-subtle transition-colors hover:bg-surface-highest">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold border border-primary/30">
                  {member.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex flex-col">
                  <span className="font-semibold text-foreground text-[14px]">{member.name} {session?.user?.id === member.userId ? '(You)' : ''}</span>
                  <span className="text-secondary-foreground text-xs">{member.email}</span>
                </div>
              </div>
              
              <div className="flex items-center gap-3">
                {isCurrentUserOwnerOrAdmin && member.role !== 'owner' ? (
                  <Select value={member.role} onValueChange={(val) => handleChangeRole(member.userId, val)} disabled={updateRoleMutation.isPending}>
                    <SelectTrigger className="w-[120px] h-8 text-xs">
                      <SelectValue placeholder="Role" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="member">Member</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
                      <SelectItem value="owner">Owner</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <span className="px-3 py-1 rounded-full bg-surface-highest border border-border text-xs font-medium text-secondary-foreground capitalize">
                    {member.role}
                  </span>
                )}
                
                {isCurrentUserOwnerOrAdmin && member.role !== 'owner' && (
                  <Button variant="outline" size="sm" onClick={() => handleRemoveMember(member.userId)} disabled={removeMemberMutation.isPending} className="text-destructive hover:bg-destructive/10 border-destructive/20 h-8 px-3">
                    Remove
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Work Teams (Squads) Section (RF18, RF37) */}
      <div
        data-testid="work-teams-section"
        className="flex flex-col gap-6 bg-surface border border-border p-6 rounded-xl shadow-sm"
      >
        <div>
          <h2 className="text-[16px] font-semibold text-foreground flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            Work Teams (Squads)
          </h2>
          <p className="text-[14px] text-secondary-foreground mt-0.5">
            Organize workspace members into functional squads for multi-assignment on tasks and features.
          </p>
        </div>

        {/* Create Work Team Form (Admins only) */}
        {isCurrentUserOwnerOrAdmin && (
          <form
            onSubmit={handleCreateTeam}
            className="flex flex-col gap-3 p-4 bg-surface-subtle border border-surface-border rounded-lg"
          >
            <h3 className="text-sm font-semibold text-foreground">Create New Squad</h3>
            <div className="flex flex-wrap gap-3 items-center">
              <Input
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                placeholder="Squad name (e.g., Core Engine, UI/UX, Growth)"
                className="flex-1 min-w-[200px]"
                required
              />
              <Input
                value={newTeamDescription}
                onChange={(e) => setNewTeamDescription(e.target.value)}
                placeholder="Description (optional)"
                className="flex-1 min-w-[200px]"
              />
              <Button
                type="submit"
                disabled={createTeamMutation.isPending || !newTeamName.trim()}
              >
                {createTeamMutation.isPending ? 'Creating...' : 'Create Squad'}
              </Button>
            </div>

            {/* Select initial members */}
            {members.length > 0 && (
              <div className="flex flex-col gap-1.5 pt-1">
                <span className="text-xs text-secondary-foreground font-medium">
                  Assign initial members (optional):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {members.map((m) => {
                    const isSelected = newTeamMemberIds.includes(m.userId);
                    return (
                      <Button
                        key={m.userId}
                        type="button"
                        variant={isSelected ? "default" : "outline"}
                        size="sm"
                        className="h-7 text-xs px-2.5 gap-1.5"
                        onClick={() => {
                          setNewTeamMemberIds((prev) =>
                            isSelected ? prev.filter((id) => id !== m.userId) : [...prev, m.userId]
                          );
                        }}
                      >
                        <span className="w-3.5 h-3.5 rounded-full bg-primary/20 text-primary flex items-center justify-center text-[9px] font-bold shrink-0">
                          {m.name.charAt(0).toUpperCase()}
                        </span>
                        <span>{m.name}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>
            )}
          </form>
        )}

        {/* Existing Work Teams List */}
        {workTeams.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted-foreground bg-surface-subtle border border-surface-border rounded-lg">
            No work teams yet. Create a squad above to enable multi-entity task assignments.
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {workTeams.map((team) => {
              const nonTeamMembers = members.filter(
                (m) => !team.members?.some((tm) => tm.userId === m.userId)
              );
              const selectedMember = selectedMemberToAdd[team.id] || "";

              return (
                <div
                  key={team.id}
                  className="flex flex-col gap-3 p-4 border border-surface-border rounded-lg bg-surface-subtle"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="p-2 rounded-md bg-primary/10 text-primary border border-primary/20">
                        <Users className="w-4 h-4" />
                      </span>
                      <div>
                        <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
                          {team.name}
                          <span className="text-[11px] font-normal px-2 py-0.5 rounded-full bg-surface-highest text-secondary-foreground border border-border">
                            {team.members?.length || 0} {team.members?.length === 1 ? 'member' : 'members'}
                          </span>
                        </h3>
                        {team.description && (
                          <p className="text-xs text-secondary-foreground mt-0.5">{team.description}</p>
                        )}
                      </div>
                    </div>

                    {isCurrentUserOwnerOrAdmin && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          if (confirm(`Are you sure you want to delete squad "${team.name}"?`)) {
                            deleteTeamMutation.mutate(team.id);
                          }
                        }}
                        disabled={deleteTeamMutation.isPending}
                        className="text-destructive hover:bg-destructive/10 border-destructive/20 h-8 text-xs gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Squad</span>
                      </Button>
                    )}
                  </div>

                  {/* Member Badges */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {team.members && team.members.length > 0 ? (
                      team.members.map((tm) => (
                        <span
                          key={tm.userId}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-surface-highest text-foreground border border-border"
                        >
                          <span className="w-4 h-4 rounded-full bg-primary/20 text-primary flex items-center justify-center text-[9px] font-bold shrink-0">
                            {tm.name?.charAt(0).toUpperCase() || "?"}
                          </span>
                          <span>{tm.name}</span>
                          {isCurrentUserOwnerOrAdmin && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-4 w-4 p-0 text-muted-foreground hover:bg-surface-canvas hover:text-foreground rounded-full ml-1"
                              onClick={() =>
                                removeMemberFromTeamMutation.mutate({
                                  teamId: team.id,
                                  userId: tm.userId,
                                })
                              }
                              disabled={removeMemberFromTeamMutation.isPending}
                              aria-label={`Remove ${tm.name} from squad`}
                            >
                              <X className="w-2.5 h-2.5" />
                            </Button>
                          )}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-muted-foreground italic">
                        No members assigned to this squad yet.
                      </span>
                    )}
                  </div>

                  {/* Add Member Dropdown and Action */}
                  {isCurrentUserOwnerOrAdmin && nonTeamMembers.length > 0 && (
                    <div className="flex items-center gap-2 pt-2 border-t border-border/40">
                      <Select
                        value={selectedMember}
                        onValueChange={(val) =>
                          setSelectedMemberToAdd((prev) => ({ ...prev, [team.id]: val }))
                        }
                      >
                        <SelectTrigger className="w-[200px] h-8 text-xs">
                          <SelectValue placeholder="Add member to squad..." />
                        </SelectTrigger>
                        <SelectContent>
                          {nonTeamMembers.map((m) => (
                            <SelectItem key={m.userId} value={m.userId} className="text-xs">
                              {m.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs gap-1"
                        disabled={!selectedMember || addMemberToTeamMutation.isPending}
                        onClick={() => {
                          if (selectedMember) {
                            addMemberToTeamMutation.mutate({
                              teamId: team.id,
                              userId: selectedMember,
                            });
                          }
                        }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Member</span>
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
