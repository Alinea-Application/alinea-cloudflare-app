import { useEffect, useState } from 'react';
import { authClient } from '../lib/auth-client';
import { useProjectStore } from '../store/projectStore';
import { Button } from '../components/ui/button';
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
  invitedBy: string;
  createdAt: string;
};

export default function Team() {
  const { currentProject } = useProjectStore();
  const { data: session } = authClient.useSession();
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [isInviting, setIsInviting] = useState(false);

  const fetchTeam = async () => {
    if (!currentProject) return;
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/projects/team/${currentProject.id}`, {
        credentials: 'include'
      });
      if (res.ok) {
        const data = await res.json();
        setMembers(data.members || []);
        setInvites(data.invites || []);
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to fetch team');
      }
    } catch (e) {
      toast.error('Network error fetching team');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTeam();
  }, [currentProject]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail) return;
    setIsInviting(true);
    
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/projects/team/${currentProject?.id}/invite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: inviteEmail, role: inviteRole })
      });
      
      if (res.ok) {
        toast.success(`Invitation sent to ${inviteEmail}`);
        setInviteEmail('');
        fetchTeam();
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to invite user');
      }
    } catch (e) {
      toast.error('Error inviting user');
    } finally {
      setIsInviting(false);
    }
  };

  const handleRemoveMember = async (userId: string) => {
    if (!confirm('Are you sure you want to remove this member?')) return;
    
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/projects/team/${currentProject?.id}/member/${userId}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      if (res.ok) {
        toast.success('Member removed');
        fetchTeam();
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to remove member');
      }
    } catch (e) {
      toast.error('Error removing member');
    }
  };

  const handleRemoveInvite = async (inviteId: string) => {
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/projects/team/${currentProject?.id}/invite/${inviteId}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      if (res.ok) {
        toast.success('Invitation revoked');
        fetchTeam();
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to revoke invite');
      }
    } catch (e) {
      toast.error('Error revoking invite');
    }
  };

  const handleChangeRole = async (userId: string, newRole: string) => {
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/projects/team/${currentProject?.id}/member/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ role: newRole })
      });
      
      if (res.ok) {
        toast.success('Role updated');
        fetchTeam();
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to update role');
      }
    } catch (e) {
      toast.error('Error updating role');
    }
  };

  const isCurrentUserOwnerOrAdmin = currentProject?.role === 'owner' || currentProject?.role === 'admin';

  if (isLoading) {
    return <div className="p-8 text-secondary-foreground">Loading team...</div>;
  }

  return (
    <div className="max-w-4xl mx-auto flex flex-col gap-8 pb-12 animate-in fade-in duration-300">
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
            <input 
              type="email" 
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Email address"
              className="flex-1 min-w-[200px] bg-surface-highest border border-border rounded-md px-4 py-2 text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors text-[14px]"
              required
            />
            <select 
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="bg-surface-highest border border-border rounded-md px-4 py-2 text-foreground focus:outline-none focus:border-primary transition-colors text-[14px]"
            >
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </select>
            <Button type="submit" disabled={isInviting}>
              {isInviting ? 'Sending...' : 'Send Invite'}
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
                {isCurrentUserOwnerOrAdmin && (
                  <Button variant="outline" size="sm" onClick={() => handleRemoveInvite(invite.id)} className="text-destructive hover:bg-destructive/10 border-destructive/20 h-8">
                    Revoke
                  </Button>
                )}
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
                  <select 
                    value={member.role}
                    onChange={(e) => handleChangeRole(member.userId, e.target.value)}
                    className="bg-surface border border-border rounded-md px-3 py-1.5 text-foreground focus:outline-none focus:border-primary text-xs cursor-pointer"
                  >
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                    <option value="owner">Owner</option>
                  </select>
                ) : (
                  <span className="px-3 py-1 rounded-full bg-surface-highest border border-border text-xs font-medium text-secondary-foreground capitalize">
                    {member.role}
                  </span>
                )}
                
                {isCurrentUserOwnerOrAdmin && member.role !== 'owner' && (
                  <Button variant="outline" size="sm" onClick={() => handleRemoveMember(member.userId)} className="text-destructive hover:bg-destructive/10 border-destructive/20 h-8 px-3">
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
