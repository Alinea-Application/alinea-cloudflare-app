import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { authClient } from '../lib/auth-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useProjectStore } from '../store/projectStore';
import { toast } from 'sonner';

export function Onboarding() {
  const { data: session } = authClient.useSession();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const { setCurrentProject } = useProjectStore();

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name) return;

    setLoading(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name })
      });
      
      if (!res.ok) throw new Error('Failed to create project');
      const project = await res.json();
      setCurrentProject(project);
      toast.success("Workspace created successfully");
      navigate(`/${project.slug}/dashboard`);
    } catch (err) {
      console.error(err);
      toast.error('Failed to create project');
    } finally {
      setLoading(false);
    }
  };

  if (!session) {
    return <div className="p-8 text-center text-foreground">Please log in to continue.</div>;
  }

  return (
    <div className="min-h-screen bg-surface-canvas flex items-center justify-center p-4">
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
