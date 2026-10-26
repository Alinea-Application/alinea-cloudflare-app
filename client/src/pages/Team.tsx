import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { authClient } from '../lib/auth-client';
import { useProjectStore } from '../store/projectStore';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { toast } from 'sonner';

type Member = {
  id: string;
  userId: string;
  name: string;
  email: string;
  image: string | null;
  role: string;
  createdAt: string;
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
    },
    onError: (error: Error) => {
      toast.error(error.message);
    }
  });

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

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail) return;
    inviteMutation.mutate();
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
          <p className="text-[14px] text-secondary-foreground mt-1">Manage members and roles for {currentProject?.name}</p>
        </div>
      </div>
      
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
    </div>
  );
}
