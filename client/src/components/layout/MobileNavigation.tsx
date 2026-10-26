import { NavLink, useNavigate } from 'react-router-dom';
import { 
  Settings, 
  LogOut,
  KanbanSquare,
  ChevronDown,
  Plus,
  Check,
  Menu
} from 'lucide-react';
import { Button } from '../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '../ui/sheet';
import { useState } from 'react';

export function MobileNavigation({
  currentProject,
  projects,
  session,
  navItems,
  handleSwitchProject,
  handleSignOut,
  setIsCreateOpen
}: any) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  if (!currentProject || !projects || projects.length === 0) {
    return null;
  }

  return (
    <div className="md:hidden flex items-center">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon" className="md:hidden">
            <Menu className="w-5 h-5" />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="w-[280px] p-0 flex flex-col bg-surface-canvas border-r border-border">
          <SheetHeader className="p-0 border-b border-border text-left">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-[64px] flex items-center justify-between px-6 cursor-pointer hover:bg-surface-highest transition-colors w-full text-left rounded-none">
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
                {projects.map((project: any) => (
                  <DropdownMenuItem
                    key={project.id}
                    onClick={() => {
                      handleSwitchProject(project);
                      setOpen(false);
                    }}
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
                  onClick={() => {
                    setIsCreateOpen(true);
                    setOpen(false);
                  }}
                  className="cursor-pointer"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Create New Workspace
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SheetHeader>

          <nav className="flex-1 px-3 py-6 space-y-1 overflow-y-auto">
            {navItems.map((item: any) => (
              <NavLink
                key={item.name}
                to={item.path}
                onClick={() => setOpen(false)}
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
                <DropdownMenuItem
                  className="cursor-pointer"
                  onClick={() => {
                    setOpen(false);
                    navigate(`/${currentProject?.slug || ''}/settings/profile`);
                  }}
                >
                  <Settings className="w-4 h-4 mr-2" />
                  Profile Settings
                </DropdownMenuItem>
                <DropdownMenuItem className="cursor-pointer text-destructive focus:text-destructive" onClick={handleSignOut}>
                  <LogOut className="w-4 h-4 mr-2" />
                  Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
