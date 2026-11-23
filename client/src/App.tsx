import { useEffect } from 'react';
import { Routes, Route, Link, Navigate, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import Features from './pages/Features';
import Settings from './pages/Settings';
import Profile from './pages/Profile';
import Triage from './pages/Triage';
import Board from './pages/Board';
import { Onboarding } from './pages/Onboarding';
import { NotFound } from './pages/NotFound';
import Team from './pages/Team';
import InviteAccept from './pages/InviteAccept';
import Roadmap from './pages/Roadmap';
import { authClient } from './lib/auth-client';
import { AppShell } from './components/layout/AppShell';
import { useProjectStore } from './store/projectStore';
import { initThemeListener, applyTheme, getStoredTheme } from './lib/theme';

function WorkspaceRedirect() {
  const { data: session, isPending: isSessionPending } = authClient.useSession();
  const navigate = useNavigate();
  const { setCurrentProject } = useProjectStore();
  const userId = session?.user?.id;

  const { data: projects = [], isLoading: isLoadingProjects } = useQuery({
    queryKey: ['projects'],
    queryFn: async () => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/projects`, {
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Failed to fetch projects');
      return res.json() as Promise<any[]>;
    },
    enabled: !!userId,
  });

  useEffect(() => {
    if (isSessionPending) return;
    if (!userId) {
      navigate('/login', { replace: true });
      return;
    }
    if (!isLoadingProjects) {
      if (projects.length === 0) {
        setCurrentProject(null);
        navigate('/onboarding', { replace: true });
      } else {
        setCurrentProject(projects[0]);
        navigate(`/${projects[0].slug}/dashboard`, { replace: true });
      }
    }
  }, [userId, isSessionPending, isLoadingProjects, projects, navigate, setCurrentProject]);

  return (
    <div className="min-h-screen bg-surface-canvas flex items-center justify-center text-foreground font-semibold">
      Loading workspace...
    </div>
  );
}

function App() {
  const { data: session } = authClient.useSession();

  // Maintain reactive system color-scheme listener and initial theme apply
  useEffect(() => {
    applyTheme(getStoredTheme());
    const cleanup = initThemeListener();
    return cleanup;
  }, []);

  // Fetch server theme setting once on user login if available
  useEffect(() => {
    if (!session?.user?.id) return;
    fetch(`${import.meta.env.VITE_API_URL || ''}/api/settings`, { credentials: 'include' })
      .then((r) => r.json())
      .then((data) => {
        if (data?.theme) {
          localStorage.setItem('theme', data.theme);
          applyTheme(data.theme);
        }
      })
      .catch(() => {});
  }, [session?.user?.id]);

  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/onboarding" element={<Onboarding />} />
      <Route path="/invite/:token" element={<InviteAccept />} />
      
      {/* Explicit workspace resolver before dynamic :slug */}
      <Route path="/dashboard" element={<WorkspaceRedirect />} />
      
      {/* Protected routes wrapped in AppShell */}
      <Route path="/:slug" element={<AppShell />}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="features" element={<Features />} />
        <Route path="board" element={<Board />} />
        <Route path="triage" element={<Triage />} />
        <Route path="roadmap" element={<Roadmap />} />
        <Route path="settings" element={<Settings />} />
        <Route path="settings/profile" element={<Profile />} />
        <Route path="profile" element={<Navigate to="settings/profile" replace />} />
        <Route path="team" element={<Team />} />
        <Route path="boards" element={<Navigate to="features" replace />} />
      </Route>
      
      {/* 404 Catch All */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

function Home() {
  const { data: session } = authClient.useSession();

  return (
    <div className="min-h-screen bg-surface-canvas text-foreground selection:bg-primary-container">
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] rounded-full bg-primary/10 blur-[120px]" />
        <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] rounded-full bg-accent-info/10 blur-[120px]" />
      </div>

      <header className="relative z-20 flex justify-end p-6">
        {session ? (
          <Link to="/dashboard" className="px-6 py-2 rounded-lg bg-primary hover:bg-primary-hover text-primary-foreground font-medium transition-colors">
            Go to Dashboard
          </Link>
        ) : (
          <Link to="/login" className="px-6 py-2 rounded-lg bg-surface border border-border hover:bg-surface-highest text-foreground font-medium transition-colors">
            Sign In
          </Link>
        )}
      </header>

      <main className="relative z-10 container mx-auto px-6 pt-10 pb-20 flex flex-col items-center justify-center min-h-[80vh]">
        <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight text-center mb-6 text-foreground">
          Real-time Edge <br /> Collaboration
        </h1>
        
        <p className="max-w-2xl text-center text-lg md:text-xl text-secondary-foreground mb-10">
          Experience zero-latency state synchronization powered by Cloudflare Workers and PartyKit. Built with React, Tailwind CSS, and Conflict-free Replicated Data Types (CRDTs).
        </p>

        <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-6 w-full max-w-5xl">
          <FeatureCard 
            title="CRDT Synchronization"
            description="Automatic concurrent edit merging powered by Yjs and y-partyserver without database locks."
            icon="⚡"
          />
          <FeatureCard 
            title="Edge Deployment"
            description="0ms cold starts and horizontal scaling worldwide using Cloudflare Durable Objects."
            icon="🌍"
          />
          <FeatureCard 
            title="Type-Safe End-to-End"
            description="From Drizzle ORM to React components, full TypeScript coverage across the monorepo."
            icon="🛡️"
          />
        </div>
      </main>
    </div>
  );
}

function FeatureCard({ title, description, icon }: { title: string, description: string, icon: string }) {
  return (
    <div className="p-6 rounded-2xl bg-surface border border-border hover:bg-surface-highest transition-colors group cursor-default">
      <div className="text-3xl mb-4 group-hover:scale-110 transition-transform origin-left">{icon}</div>
      <h3 className="text-xl font-semibold mb-2 text-foreground">{title}</h3>
      <p className="text-secondary-foreground leading-relaxed">{description}</p>
    </div>
  );
}

export default App;
