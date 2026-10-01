import { authClient } from '../lib/auth-client';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';

export function Dashboard() {
  const { data: session, isPending } = authClient.useSession();
  const navigate = useNavigate();

  if (isPending) {
    return <div className="min-h-screen bg-neutral-950 flex items-center justify-center text-white">Loading...</div>;
  }

  if (!session) {
    navigate('/login');
    return null;
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-foreground tracking-tight">Overview</h2>
          <p className="text-secondary-foreground text-[14px]">
            Welcome back, {session.user.name}. Here's what's happening today.
          </p>
        </div>
        
        {/* Empty State for now */}
        <div className="flex flex-col items-center justify-center p-12 bg-surface-container border border-border rounded-lg border-dashed">
          <div className="w-12 h-12 rounded-full bg-surface-highest flex items-center justify-center mb-4">
            <svg className="w-6 h-6 text-secondary-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
          </div>
          <h3 className="text-[16px] font-semibold text-foreground mb-1">No boards yet</h3>
          <p className="text-[14px] text-secondary-foreground text-center max-w-[300px] mb-6">
            Get started by creating a new Kanban board to manage your tasks and features.
          </p>
          <button className="bg-primary hover:bg-primary-hover text-primary-foreground text-[14px] font-medium px-4 py-2 rounded-md transition-colors">
            Create Board
          </button>
        </div>
      </div>
    </AppShell>
  );
}
