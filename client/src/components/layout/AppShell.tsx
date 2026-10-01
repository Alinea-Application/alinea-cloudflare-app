import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Settings, 
  Users, 
  LogOut,
  KanbanSquare,
  Search,
  Bell
} from 'lucide-react';
import { authClient } from '../../lib/auth-client';

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { data: session } = authClient.useSession();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await authClient.signOut();
    navigate('/login');
  };

  const navItems = [
    { name: 'Dashboard', icon: LayoutDashboard, path: '/dashboard' },
    { name: 'Feedback', icon: KanbanSquare, path: '/features' },
    { name: 'Team', icon: Users, path: '/team' },
    { name: 'Settings', icon: Settings, path: '/settings' },
  ];

  return (
    <div className="min-h-screen bg-background flex w-full">
      {/* Sidebar Navigation */}
      <aside className="w-[260px] border-r border-border bg-surface-canvas flex flex-col hidden md:flex h-screen sticky top-0">
        
        {/* Brand Header */}
        <div className="h-[64px] border-b border-border flex items-center px-6">
          <div className="w-8 h-8 rounded bg-primary flex items-center justify-center mr-3 shadow-[0_0_12px_rgba(78,222,163,0.3)]">
            <KanbanSquare className="w-5 h-5 text-primary-foreground" />
          </div>
          <span className="font-bold text-[16px] text-foreground tracking-tight">Alinea</span>
        </div>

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
          <div className="flex items-center gap-3 px-3 py-2">
            <div className="w-8 h-8 rounded-full bg-surface-highest border border-border flex items-center justify-center text-[12px] font-bold text-foreground">
              {session?.user?.name?.charAt(0).toUpperCase() || 'U'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-medium text-foreground truncate">
                {session?.user?.name || 'User'}
              </p>
              <p className="text-[12px] text-secondary-foreground truncate">
                {session?.user?.email || 'user@example.com'}
              </p>
            </div>
            <button 
              onClick={handleSignOut}
              className="p-1.5 text-secondary-foreground hover:text-destructive transition-colors rounded-md hover:bg-surface-highest"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 bg-background">
        
        {/* Top Header */}
        <header className="h-[64px] border-b border-border bg-surface-canvas flex items-center justify-between px-6 sticky top-0 z-10">
          
          {/* Left: Global Search Placeholder */}
          <div className="flex items-center flex-1">
            <div className="relative w-full max-w-md hidden sm:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-secondary-foreground" />
              <input 
                type="text" 
                placeholder="Search boards, tasks..." 
                className="w-full h-9 bg-surface border border-border rounded-md pl-9 pr-4 text-[14px] text-foreground placeholder:text-secondary-foreground focus:outline-none focus:border-ring transition-colors shadow-sm"
              />
            </div>
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-4">
            <button className="relative p-2 text-secondary-foreground hover:text-foreground transition-colors rounded-full hover:bg-surface-highest">
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-accent-danger border border-surface-canvas"></span>
            </button>
          </div>
        </header>

        {/* Page Content Viewport */}
        <div className="flex-1 overflow-auto p-6">
          <div className="max-w-[1400px] mx-auto w-full">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
