import { useEffect, useState } from 'react';
import { NavLink, useNavigate, useParams, Outlet } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Settings, 
  Users, 
  LogOut,
  KanbanSquare,
  Search,
  Bell,
  ChevronDown,
  Plus,
  Check,
  Inbox
} from 'lucide-react';
import { authClient } from '../../lib/auth-client';
import { useProjectStore } from '../../store/projectStore';
import { Button } from '../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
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
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<Project[]>([]);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    // Check for implicit OAuth linking
    const intent = sessionStorage.getItem('oauth_intent_provider');
    if (intent) {
      sessionStorage.removeItem('oauth_intent_provider');
      if (authClient.listAccounts) {
        authClient.listAccounts().then((res: any) => {
          const accounts = res.data || [];
          if (accounts.length > 1) {
            const target = accounts.find((a: any) => a.providerId === intent);
            // If the account was created in the last 60 seconds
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

  useEffect(() => {
    if (isPending) return; // Still loading session
    if (!userId) {
      navigate('/login');
      return;
    }
    
    fetch(`${import.meta.env.VITE_API_URL}/api/projects`, {
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include'
    })
    .then(res => res.json())
    .then(data => {
      if (data.length === 0) {
        navigate('/onboarding');
      } else {
        setProjects(data);
        const found = data.find((p: Project) => p.slug === slug);
        if (found) {
          setCurrentProject(found);
        } else {
          // Slug doesn't match any project — redirect to first one
          setCurrentProject(data[0]);
          navigate(`/${data[0].slug}/dashboard`, { replace: true });
        }
      }
      setLoading(false);
    })
    .catch(err => {
      console.error(err);
      setLoading(false);
    });
  }, [userId, isPending, slug, navigate, setCurrentProject]);

  const handleSignOut = async () => {
    await authClient.signOut();
    setCurrentProject(null);
    navigate('/login');
  };

  const handleSwitchProject = (project: Project) => {
    setCurrentProject(project);
    navigate(`/${project.slug}/dashboard`);
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWorkspaceName) return;

    setIsCreating(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: newWorkspaceName })
      });
      
      if (!res.ok) throw new Error('Failed to create project');
      const project = await res.json();
      
      setProjects(prev => [...prev, project]);
      setCurrentProject(project);
      setIsCreateOpen(false);
      setNewWorkspaceName('');
      toast.success("Workspace created successfully");
      navigate(`/${project.slug}/dashboard`);
    } catch (err) {
      console.error(err);
      toast.error('Failed to create project');
    } finally {
      setIsCreating(false);
    }
  };

  if (loading) {
    return <div className="min-h-screen bg-surface-canvas flex items-center justify-center text-foreground font-semibold">Loading Workspace...</div>;
  }

  const navItems = [
    { name: 'Dashboard', icon: LayoutDashboard, path: `/${currentProject?.slug}/dashboard` },
    { name: 'Feedback', icon: Inbox, path: `/${currentProject?.slug}/features` },
    { name: 'Triage', icon: Inbox, path: `/${currentProject?.slug}/triage` },
    { name: 'Board', icon: KanbanSquare, path: `/${currentProject?.slug}/board` },
    { name: 'Team', icon: Users, path: `/${currentProject?.slug}/team` },
    { name: 'Project Settings', icon: Settings, path: `/${currentProject?.slug}/settings` },
  ];

  return (
    <div className="min-h-screen bg-surface-canvas flex w-full">
      {/* Sidebar Navigation */}
      <aside className="w-[260px] border-r border-border bg-surface-canvas flex flex-col hidden md:flex h-screen sticky top-0">
        
        {/* Project Switcher (Radix DropdownMenu) */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-[64px] border-b border-border flex items-center justify-between px-6 cursor-pointer hover:bg-surface-highest transition-colors w-full text-left rounded-none">
              <div className="flex items-center">
                <div className="w-8 h-8 rounded bg-primary flex items-center justify-center mr-3 shadow-[0_0_12px_rgba(78,222,163,0.3)]">
                  <KanbanSquare className="w-5 h-5 text-primary-foreground" />
                </div>
                <div className="flex flex-col items-start">
                  <span className="font-bold text-[14px] text-foreground tracking-tight leading-tight">{currentProject?.name}</span>
                  <span className="text-[11px] text-secondary-foreground font-medium capitalize">{currentProject?.role}</span>
                </div>
              </div>
              <ChevronDown className="w-4 h-4 text-secondary-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-[240px]">
            <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-secondary-foreground font-semibold">
              Your Workspaces
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {projects.map(project => (
              <DropdownMenuItem
                key={project.id}
                onClick={() => handleSwitchProject(project)}
                className="flex items-center justify-between cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded bg-primary-container flex items-center justify-center">
                    <span className="text-[10px] font-bold text-primary">{project.name.charAt(0).toUpperCase()}</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[13px] font-medium">{project.name}</span>
                    <span className="text-[11px] text-secondary-foreground capitalize">{project.role}</span>
                  </div>
                </div>
                {currentProject?.id === project.id && (
                  <Check className="w-4 h-4 text-primary" />
                )}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => setIsCreateOpen(true)}
              className="cursor-pointer"
            >
              <Plus className="w-4 h-4 mr-2" />
              Create New Workspace
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-6 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.name}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-md text-[14px] font-medium transition-all duration-200 ${
                  isActive
                    ? 'bg-primary-container text-primary'
                    : 'text-secondary-foreground hover:bg-surface-highest hover:text-foreground'
                }`
              }
            >
              <item.icon className="w-[18px] h-[18px]" />
              {item.name}
            </NavLink>
          ))}
        </nav>

        {/* User Footer */}
        <div className="p-4 border-t border-border">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="flex justify-start items-center gap-3 px-3 py-2 w-full text-left rounded-md hover:bg-surface-highest transition-colors cursor-pointer h-auto focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:ring-offset-surface-canvas">
                <div className="w-8 h-8 rounded-full bg-surface-highest border border-border flex shrink-0 items-center justify-center text-[12px] font-bold text-foreground">
                  {session?.user?.name?.charAt(0).toUpperCase() || 'U'}
                </div>
                <div className="flex-1 min-w-0 flex flex-col items-start">
                  <p className="text-[14px] font-medium text-foreground truncate w-full text-left">
                    {session?.user?.name || 'User'}
                  </p>
                  <p className="text-[12px] text-secondary-foreground truncate w-full text-left">
                    {session?.user?.email || 'user@example.com'}
                  </p>
                </div>
                <ChevronDown className="w-4 h-4 text-secondary-foreground shrink-0 ml-auto" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-[240px]">
              <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-secondary-foreground font-semibold">
                Account
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="cursor-pointer" onClick={() => navigate(`/${currentProject?.slug}/settings/profile`)}>
                <Settings className="w-4 h-4 mr-2" />
                Profile Settings
              </DropdownMenuItem>
              <DropdownMenuItem className="cursor-pointer text-destructive focus:text-destructive" onClick={handleSignOut}>
                <LogOut className="w-4 h-4 mr-2" />
                Sign Out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <div className="px-3 pt-2 pb-1 text-center">
            <span className="text-[10px] text-secondary-foreground/60 font-mono tracking-wider uppercase select-none">
              v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev'}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 bg-surface-canvas">
        
        {/* Top Header */}
        <header className="h-[64px] border-b border-border bg-surface-canvas flex items-center justify-between px-6 sticky top-0 z-10">
          
          {/* Left: Global Search */}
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

          {/* Right: Actions */}
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="relative text-secondary-foreground rounded-full hover:bg-surface-highest">
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-destructive border border-surface-canvas"></span>
            </Button>
          </div>
        </header>

        {/* Page Content Viewport */}
        <div className="flex-1 overflow-auto p-6">
          <div className="max-w-[1400px] mx-auto w-full">
            <Outlet />
          </div>
        </div>
      </main>

      {/* Create Workspace Dialog */}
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
              <Button type="submit" disabled={isCreating || !newWorkspaceName.trim()}>
                {isCreating ? 'Creating...' : 'Create'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
