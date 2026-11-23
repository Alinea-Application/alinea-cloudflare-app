import { useEffect, useState } from 'react';
import { useNavigate, useParams, Outlet } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Settings, 
  Users, 
  KanbanSquare,
  Search,
  Bell,
  Inbox,
  Map
} from 'lucide-react';
import { authClient } from '../../lib/auth-client';
import { useProjectStore } from '../../store/projectStore';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../ui/dialog';
import { Input } from '../ui/input';
import { toast } from 'sonner';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { DesktopSidebar } from './DesktopSidebar';
import { MobileNavigation } from './MobileNavigation';

declare const __APP_VERSION__: string;

interface Project {
  id: string;
  name: string;
  slug: string;
  role: string;
}

export function AppShell() {
  const { data: session, isPending } = authClient.useSession();
  const navigate = useNavigate();
  const { slug } = useParams();
  const { currentProject, setCurrentProject } = useProjectStore();
  const queryClient = useQueryClient();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newWorkspaceName, setNewWorkspaceName] = useState('');

  useEffect(() => {
    const intent = sessionStorage.getItem('oauth_intent_provider');
    if (intent) {
      sessionStorage.removeItem('oauth_intent_provider');
      if (authClient.listAccounts) {
        authClient.listAccounts().then((res: any) => {
          const accounts = res.data || [];
          if (accounts.length > 1) {
            const target = accounts.find((a: any) => a.providerId === intent);
            if (target && new Date(target.createdAt).getTime() > Date.now() - 60000) {
              toast.success("Account Linked", { 
                description: `We automatically linked your ${intent} account to your existing profile.`,
                duration: 6000
              });
              return;
            }
          }
          toast.success("Welcome back!");
        }).catch(() => toast.success("Welcome back!"));
      } else {
        toast.success("Welcome back!");
      }
    }
  }, []);

  const userId = session?.user?.id;

  // 1. Auth Guard
  useEffect(() => {
    if (isPending) return;
    if (!userId) {
      navigate('/login', { replace: true });
    }
  }, [userId, isPending, navigate]);

  const { data: projects = [], isLoading: isLoadingProjects } = useQuery({
    queryKey: ['projects'],
    queryFn: async () => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/projects`, {
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Failed to fetch projects');
      return res.json() as Promise<Project[]>;
    },
    enabled: !!userId,
  });

  // 2. Strict Project & Slug Validation Guard
  useEffect(() => {
    if (isPending || isLoadingProjects || !userId) return;

    // Case A: User has 0 projects in DB -> unconditionally clear ghost state & go to onboarding
    if (projects.length === 0) {
      setCurrentProject(null);
      navigate('/onboarding', { replace: true });
      return;
    }

    // Case B: User has >= 1 projects in DB -> validate URL slug against real DB projects
    const matched = projects.find((p) => p.slug === slug);
    if (!matched) {
      // Slug does not exist for this user (deleted, typo, or ghost slug like /patal-r5rn)
      setCurrentProject(projects[0]);
      navigate(`/${projects[0].slug}/dashboard`, { replace: true });
      return;
    }

    // Sync Zustand source of truth with database record
    if (!currentProject || currentProject.id !== matched.id || currentProject.role !== matched.role) {
      setCurrentProject(matched);
    }
  }, [isLoadingProjects, isPending, projects, slug, navigate, setCurrentProject, userId, currentProject]);

  const createProjectMutation = useMutation({
    mutationFn: async (name: string) => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name })
      });
      if (!res.ok) throw new Error('Failed to create project');
      return res.json();
    },
    onSuccess: (newProject) => {
      queryClient.setQueryData(['projects'], (old: Project[]) => [...(old || []), newProject]);
      setCurrentProject(newProject);
      setIsCreateOpen(false);
      setNewWorkspaceName('');
      toast.success("Workspace created successfully");
      navigate(`/${newProject.slug}/dashboard`);
    },
    onError: () => {
      toast.error('Failed to create project');
    }
  });

  const handleSignOut = async () => {
    await authClient.signOut();
    setCurrentProject(null);
    navigate('/login');
  };

  const handleSwitchProject = (project: Project) => {
    setCurrentProject(project);
    navigate(`/${project.slug}/dashboard`);
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWorkspaceName.trim()) return;
    createProjectMutation.mutate(newWorkspaceName);
  };

  // 3. Render Barrier: NEVER render the workspace layout without an active, validated project
  const matchedProject = projects.find((p) => p.slug === slug);

  if (isPending || (isLoadingProjects && userId)) {
    return (
      <div className="min-h-screen bg-surface-canvas flex items-center justify-center text-foreground font-semibold">
        Loading Workspace...
      </div>
    );
  }

  if (!userId || projects.length === 0 || !matchedProject) {
    return (
      <div className="min-h-screen bg-surface-canvas flex items-center justify-center text-foreground font-semibold">
        Redirecting...
      </div>
    );
  }

  const navItems = [
    { name: 'Dashboard', icon: LayoutDashboard, path: `/${currentProject?.slug}/dashboard` },
    { name: 'Feedback', icon: Inbox, path: `/${currentProject?.slug}/features` },
    { name: 'Triage', icon: Inbox, path: `/${currentProject?.slug}/triage` },
    { name: 'Board', icon: KanbanSquare, path: `/${currentProject?.slug}/board` },
    { name: 'Roadmap', icon: Map, path: `/${currentProject?.slug}/roadmap` },
    { name: 'Team', icon: Users, path: `/${currentProject?.slug}/team` },
    { name: 'Project Settings', icon: Settings, path: `/${currentProject?.slug}/settings` },
  ];

  return (
    <div className="min-h-screen bg-surface-canvas flex w-full">
      <DesktopSidebar
        currentProject={currentProject}
        projects={projects}
        session={session}
        navItems={navItems}
        handleSwitchProject={handleSwitchProject}
        handleSignOut={handleSignOut}
        setIsCreateOpen={setIsCreateOpen}
      />

      <main className="flex-1 flex flex-col min-w-0 bg-surface-canvas">
        <header className="h-[64px] border-b border-border bg-surface-canvas flex items-center justify-between px-4 md:px-6 sticky top-0 z-10 gap-4">
          <MobileNavigation
            currentProject={currentProject}
            projects={projects}
            session={session}
            navItems={navItems}
            handleSwitchProject={handleSwitchProject}
            handleSignOut={handleSignOut}
            setIsCreateOpen={setIsCreateOpen}
          />

          <div className="flex items-center flex-1">
            <div className="relative w-full max-w-md hidden sm:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-secondary-foreground" />
              <Input 
                type="text" 
                placeholder="Search boards, tasks..." 
                className="w-full h-9 pl-9 pr-4 text-[14px]"
              />
            </div>
          </div>

          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="relative text-secondary-foreground rounded-full hover:bg-surface-highest">
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-destructive border border-surface-canvas"></span>
            </Button>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-4 md:p-6">
          <div className="w-full h-full">
            <Outlet />
          </div>
        </div>
      </main>

      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="bg-surface border-border">
          <DialogHeader>
            <DialogTitle>Create Workspace</DialogTitle>
            <DialogDescription>
              Create a new workspace for your team or project.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateProject} className="flex flex-col gap-4 py-4">
            <div className="flex flex-col gap-2">
              <label className="text-[12px] font-semibold text-foreground">Workspace Name</label>
              <Input 
                value={newWorkspaceName} 
                onChange={(e) => setNewWorkspaceName(e.target.value)} 
                placeholder="e.g. Acme Corp or Project Phoenix"
                className="w-full"
                required
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createProjectMutation.isPending || !newWorkspaceName.trim()}>
                {createProjectMutation.isPending ? 'Creating...' : 'Create'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
