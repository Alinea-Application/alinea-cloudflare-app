import { useEffect, useState } from 'react';
import { authClient } from '../lib/auth-client';
import { Button } from '../components/ui/button';
import { useNavigate } from 'react-router-dom';
import { useProjectStore } from '../store/projectStore';
import { toast } from 'sonner';

export default function Settings() {
  const navigate = useNavigate();
  const { currentProject, setCurrentProject } = useProjectStore();
  
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(() => {
    return (localStorage.getItem('theme') as 'light' | 'dark' | 'system') || 'system';
  });
  const [accounts, setAccounts] = useState<{ id: string, providerId: string }[]>([]);
  const [providers, setProviders] = useState<{github?: boolean, google?: boolean}>({});
  const [isDeleting, setIsDeleting] = useState(false);
  
  const [newPassword, setNewPassword] = useState('');
  const [isSettingPassword, setIsSettingPassword] = useState(false);

  const fetchAccounts = () => {
    if (authClient.listAccounts) {
      authClient.listAccounts().then((res: any) => {
        if (res.data) setAccounts(res.data);
      });
    } else if (authClient.getSession) {
      authClient.getSession().then((res: any) => {
        if (res.data?.user?.accounts) setAccounts(res.data.user.accounts);
      });
    }
  };

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL}/api/settings`, { credentials: 'include' })
      .then(r => r.json())
      .then(data => {
        if (data.theme) {
          setTheme(data.theme);
          applyTheme(data.theme);
          localStorage.setItem('theme', data.theme);
        }
      });
      
    fetch(`${import.meta.env.VITE_API_URL}/api/auth-providers`)
      .then(r => r.json())
      .then(data => setProviders(data));
      
    fetchAccounts();
  }, []);

  const applyTheme = (t: string) => {
    const root = document.documentElement;
    const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    root.classList.remove('light', 'dark');
    
    if (t === 'system') {
      if (isDark) root.classList.add('dark');
    } else {
      root.classList.add(t);
    }
  };

  const handleThemeChange = async (newTheme: 'light' | 'dark' | 'system') => {
    setTheme(newTheme);
    applyTheme(newTheme);
    if (newTheme === 'system') {
      localStorage.removeItem('theme');
    } else {
      localStorage.setItem('theme', newTheme);
    }
    
    await fetch(`${import.meta.env.VITE_API_URL}/api/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ theme: newTheme })
    });
  };

  const handleDeleteProject = async () => {
    if (!currentProject) return;
    
    // Quick confirmation dialog
    if (!window.confirm(`Are you absolutely sure you want to delete ${currentProject.name}? This cannot be undone.`)) {
      return;
    }

    setIsDeleting(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/projects/${currentProject.id}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      
      if (res.ok) {
        // Clear project and kick them to onboarding so they can select/create another
        setCurrentProject(null);
        navigate('/onboarding');
        toast.success("Workspace deleted successfully.");
      } else {
        const error = await res.json();
        toast.error(error.error || 'Failed to delete project');
      }
    } catch (e) {
      console.error(e);
      toast.error('An error occurred');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUnlink = async (providerId: string) => {
    const account = accounts.find(a => a.providerId === providerId);
    if (!account) return;

    if (accounts.length <= 1) {
      toast.error("You cannot unlink your only login method.");
      return;
    }

    try {
      const { error } = await authClient.unlinkAccount({ accountId: account.id });
      if (error) throw error;
      fetchAccounts();
      toast.success(`${providerId} unlinked successfully.`);
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to unlink account');
    }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    
    setIsSettingPassword(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/settings/password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ password: newPassword })
      });
      
      if (res.ok) {
        toast.success("Password set successfully!");
        setNewPassword('');
        fetchAccounts(); // Refresh accounts to reflect the new credential account
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to set password');
      }
    } catch (e) {
      console.error(e);
      toast.error('An error occurred');
    } finally {
      setIsSettingPassword(false);
    }
  };

  const hasPassword = accounts.some(a => a.providerId === 'credential');

  return (
    
      <div className="max-w-2xl mx-auto flex flex-col gap-8 pb-12">
        <h1 className="text-2xl font-bold text-foreground">Settings</h1>
        
        <div className="flex flex-col gap-4 bg-surface border border-border p-6 rounded-xl shadow-sm">
          <div>
            <h2 className="text-[16px] font-semibold text-foreground mb-1">Appearance</h2>
            <p className="text-[14px] text-secondary-foreground mb-4">Choose how Alinea looks to you.</p>
          </div>
          
          <div className="flex gap-4">
            <Button 
              variant="outline"
              onClick={() => handleThemeChange('system')}
              className={`flex-1 py-3 h-auto flex flex-col items-center gap-2 ${theme === 'system' ? 'border-primary bg-primary-container text-primary' : ''}`}
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-surface-highest to-foreground/20" />
              <span className="font-medium text-[14px]">System</span>
            </Button>
            <Button 
              variant="outline"
              onClick={() => handleThemeChange('light')}
              className={`flex-1 py-3 h-auto flex flex-col items-center gap-2 ${theme === 'light' ? 'border-primary bg-primary-container text-primary' : ''}`}
            >
              <div className="w-8 h-8 rounded-full bg-white border border-border" />
              <span className="font-medium text-[14px]">Light</span>
            </Button>
            <Button 
              variant="outline"
              onClick={() => handleThemeChange('dark')}
              className={`flex-1 py-3 h-auto flex flex-col items-center gap-2 ${theme === 'dark' ? 'border-primary bg-primary-container text-primary' : ''}`}
            >
              <div className="w-8 h-8 rounded-full bg-zinc-900 border border-zinc-700" />
              <span className="font-medium text-[14px]">Dark</span>
            </Button>
          </div>
        </div>
        
        <div className="flex flex-col gap-4 bg-surface border border-border p-6 rounded-xl shadow-sm">
          <div>
            <h2 className="text-[16px] font-semibold text-foreground mb-1">Connected Accounts</h2>
            <p className="text-[14px] text-secondary-foreground mb-4">Link third-party accounts to sign in easily.</p>
          </div>
          
          <div className="flex flex-col gap-3">
            {providers.github && (
              <div className="flex items-center justify-between p-4 border border-surface-border rounded-lg bg-surface-subtle">
                <div className="flex items-center gap-3">
                  <svg className="w-6 h-6 text-foreground" fill="currentColor" viewBox="0 0 24 24"><path fillRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" clipRule="evenodd" /></svg>
                  <div className="flex flex-col">
                    <span className="font-semibold text-foreground text-[14px]">GitHub</span>
                    <span className="text-secondary-foreground text-xs">Link your GitHub account</span>
                  </div>
                </div>
                {accounts.some(a => a.providerId === 'github') ? (
                  <Button variant="outline" onClick={() => handleUnlink('github')} className="text-destructive hover:bg-destructive/10 border-destructive/20">
                    Unlink
                  </Button>
                ) : (
                  <Button 
                    variant="outline"
                    onClick={() => authClient.linkSocial({ provider: 'github', callbackURL: window.location.href })}
                  >
                    Connect
                  </Button>
                )}
              </div>
            )}

            {providers.google && (
              <div className="flex items-center justify-between p-4 border border-surface-border rounded-lg bg-surface-subtle">
                <div className="flex items-center gap-3">
                  <svg className="w-6 h-6 text-foreground" viewBox="0 0 24 24" fill="currentColor"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
                  <div className="flex flex-col">
                    <span className="font-semibold text-foreground text-[14px]">Google</span>
                    <span className="text-secondary-foreground text-xs">Link your Google account</span>
                  </div>
                </div>
                {accounts.some(a => a.providerId === 'google') ? (
                  <Button variant="outline" onClick={() => handleUnlink('google')} className="text-destructive hover:bg-destructive/10 border-destructive/20">
                    Unlink
                  </Button>
                ) : (
                  <Button 
                    variant="outline"
                    onClick={() => authClient.linkSocial({ provider: 'google', callbackURL: window.location.href })}
                  >
                    Connect
                  </Button>
                )}
              </div>
            )}
            
            <div className="flex items-center justify-between p-4 border border-surface-border rounded-lg bg-surface-subtle opacity-60">
              <div className="flex items-center gap-3">
                <svg className="w-6 h-6 text-[#E24329]" viewBox="0 0 24 24" fill="currentColor"><path d="M23.955 13.587l-1.342-4.135-2.664-8.189c-.135-.423-.73-.423-.867 0L16.418 9.45H7.582L4.918 1.263c-.137-.423-.73-.423-.867 0L1.387 9.452.045 13.587c-.121.38.016.795.326 1.018l11.63 8.446 11.628-8.446c.31-.222.447-.638.326-1.018z" /></svg>
                <div className="flex flex-col">
                  <span className="font-semibold text-foreground text-[14px]">GitLab</span>
                  <span className="text-secondary-foreground text-xs">Coming Soon</span>
                </div>
              </div>
              <Button variant="outline" disabled>
                Connect
              </Button>
            </div>
          </div>
        </div>

        {/* Set Password (for OAuth-only users) */}
        {!hasPassword && (
          <div className="flex flex-col gap-4 bg-surface border border-border p-6 rounded-xl shadow-sm">
            <div>
              <h2 className="text-[16px] font-semibold text-foreground mb-1">Set Password</h2>
              <p className="text-[14px] text-secondary-foreground mb-4">You signed up with a social account. Set a password here so you can log in directly with your email.</p>
            </div>
            
            <form onSubmit={handleSetPassword} className="flex gap-3 max-w-sm">
              <input 
                type="password" 
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min. 8 chars)"
                className="flex-1 bg-surface-highest border border-border rounded-md px-4 py-2 text-foreground focus:outline-none focus:border-ring transition-colors text-[14px]"
                required
                minLength={8}
              />
              <Button type="submit" disabled={isSettingPassword || newPassword.length < 8}>
                {isSettingPassword ? 'Saving...' : 'Set Password'}
              </Button>
            </form>
          </div>
        )}

        {/* Danger Zone */}
        {currentProject?.role === 'owner' && (
          <div className="flex flex-col gap-4 bg-surface border border-destructive/20 p-6 rounded-xl shadow-sm mt-4">
            <div>
              <h2 className="text-[16px] font-semibold text-destructive mb-1">Danger Zone</h2>
              <p className="text-[14px] text-secondary-foreground mb-4">Irreversible and destructive actions.</p>
            </div>
            
            <div className="flex items-center justify-between p-4 border border-destructive/10 rounded-lg bg-destructive/5">
              <div className="flex flex-col">
                <span className="font-semibold text-foreground text-[14px]">Delete Workspace</span>
                <span className="text-secondary-foreground text-xs">Permanently delete this workspace and all of its data. This cannot be undone.</span>
              </div>
              <Button 
                variant="destructive"
                onClick={handleDeleteProject}
                disabled={isDeleting}
              >
                {isDeleting ? 'Deleting...' : 'Delete Workspace'}
              </Button>
            </div>
          </div>
        )}
      </div>
    
  );
}
