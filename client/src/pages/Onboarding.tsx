import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { authClient } from '../lib/auth-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useProjectStore } from '../store/projectStore';
import { toast } from 'sonner';

type Invite = {
  id: string;
  projectId: string;
  projectName: string;
  role: string;
  invitedBy: string;
  createdAt: string;
};

export function Onboarding() {
  const { data: session } = authClient.useSession();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [invites, setInvites] = useState<Invite[]>([]);
  const queryClient = useQueryClient();
  const { currentProject, setCurrentProject } = useProjectStore();
  const userId = session?.user?.id;

  // Guard: If user already has any project, NEVER show onboarding! Redirect immediately to dashboard!
  const { data: existingProjects = [], isLoading: isLoadingProjects } = useQuery({
    queryKey: ['projects'],
    queryFn: async () => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/projects`, {
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });
      if (!res.ok) return [];
      return res.json() as Promise<any[]>;
    },
    enabled: !!userId,
  });

  useEffect(() => {
    if (!isLoadingProjects && existingProjects.length > 0) {
      const target = currentProject && existingProjects.some(p => p.id === currentProject.id)
        ? currentProject
        : existingProjects[0];
      setCurrentProject(target);
      navigate(`/${target.slug}/dashboard`, { replace: true });
    }
  }, [isLoadingProjects, existingProjects, currentProject, setCurrentProject, navigate]);

  useEffect(() => {
    if (!session) return;
    fetch(`${import.meta.env.VITE_API_URL || ""}/api/projects/invites`, {
      credentials: 'include'
    })
      .then(res => res.json())
      .then(data => setInvites(data || []))
      .catch(console.error);
  }, [session]);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name) return;

    setLoading(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name })
      });
      
      if (!res.ok) throw new Error('Failed to create project');
      const project = await res.json();
      setCurrentProject(project);
      toast.success("Workspace created successfully");
      queryClient.setQueryData(['projects'], (old: any[] = []) => [...(old || []), project]);
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      navigate(`/${project.slug}/dashboard`, { replace: true });
    } catch (err) {
      console.error(err);
      toast.error('Failed to create project');
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptInvite = async (inviteId: string) => {
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/projects/invites/${inviteId}/accept`, {
        method: 'POST',
        credentials: 'include'
      });
      if (res.ok) {
        const data = await res.json();
        setCurrentProject(data.project);
        toast.success(`Joined ${data.project.name} successfully`);
        queryClient.setQueryData(['projects'], (old: any[] = []) => [...(old || []), data.project]);
        queryClient.invalidateQueries({ queryKey: ['projects'] });
        navigate(`/${data.project.slug}/dashboard`, { replace: true });
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to accept invite');
      }
    } catch (e) {
      toast.error('Error accepting invite');
    }
  };

  if (!session) {
    return <div className="p-8 text-center text-foreground">Please log in to continue.</div>;
  }

  return (
    <div className="min-h-screen bg-surface-canvas flex flex-col items-center justify-center p-4 gap-6">
      
      {invites.length > 0 && (
        <div className="bg-surface border border-primary/30 p-8 rounded-2xl shadow-[0_0_20px_rgba(78,222,163,0.1)] w-full max-w-md animate-in fade-in slide-in-from-bottom-4">
          <h2 className="text-xl font-bold text-foreground mb-4">Pending Invitations</h2>
          <div className="flex flex-col gap-3">
            {invites.map(invite => (
              <div key={invite.id} className="flex flex-col gap-3 p-4 border border-border rounded-lg bg-surface-highest">
                <div>
                  <div className="font-semibold text-foreground text-[15px]">{invite.projectName}</div>
                  <div className="text-secondary-foreground text-xs mt-1">Invited by {invite.invitedBy} to join as {invite.role}</div>
                </div>
                <Button onClick={() => handleAcceptInvite(invite.id)} className="w-full">
                  Accept Invitation
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-surface border border-border p-8 rounded-2xl shadow-xl w-full max-w-md">
        <h1 className="text-2xl font-bold text-foreground mb-2">Welcome to Alinea, {session.user.name.split(' ')[0]}!</h1>
        <p className="text-secondary-foreground text-[14px] mb-8">
          Let's create your first workspace. You can invite your team and manage all your features here.
        </p>

        <form onSubmit={handleCreateProject} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <label className="text-[14px] font-semibold text-foreground">Workspace Name</label>
            <Input 
              value={name} 
              onChange={(e) => setName(e.target.value)} 
              placeholder="e.g. Acme Corp or Project Phoenix"
              className="w-full"
              required
            />
          </div>
          <Button type="submit" disabled={loading || !name} className="mt-4 w-full">
            {loading ? 'Creating...' : 'Create Workspace'}
          </Button>
        </form>
      </div>
    </div>
  );
}
