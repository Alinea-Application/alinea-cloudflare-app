import { useEffect, useState } from 'react';
import { AppShell } from '../components/layout/AppShell';

export default function Settings() {
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>('system');

  useEffect(() => {
    fetch('/api/settings')
      .then(r => r.json())
      .then(data => {
        if (data.theme) {
          setTheme(data.theme);
          applyTheme(data.theme);
        }
      });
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
    
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme: newTheme })
    });
  };

  return (
    <AppShell>
      <div className="max-w-2xl mx-auto flex flex-col gap-8">
        <h1 className="text-2xl font-bold text-foreground">Settings</h1>
        
        <div className="flex flex-col gap-4 bg-surface border border-border p-6 rounded-xl shadow-sm">
          <div>
            <h2 className="text-[16px] font-semibold text-foreground mb-1">Appearance</h2>
            <p className="text-[14px] text-secondary-foreground mb-4">Choose how Alinea looks to you.</p>
          </div>
          
          <div className="flex gap-4">
            <button 
              onClick={() => handleThemeChange('system')}
              className={`flex-1 py-3 px-4 border rounded-lg flex flex-col items-center gap-2 transition-colors ${theme === 'system' ? 'border-primary bg-primary-container text-primary' : 'border-border bg-surface-canvas hover:border-primary/50 text-foreground'}`}
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-surface-highest to-foreground/20" />
              <span className="font-medium text-[14px]">System</span>
            </button>
            <button 
              onClick={() => handleThemeChange('light')}
              className={`flex-1 py-3 px-4 border rounded-lg flex flex-col items-center gap-2 transition-colors ${theme === 'light' ? 'border-primary bg-primary-container text-primary' : 'border-border bg-surface-canvas hover:border-primary/50 text-foreground'}`}
            >
              <div className="w-8 h-8 rounded-full bg-white border border-border" />
              <span className="font-medium text-[14px]">Light</span>
            </button>
            <button 
              onClick={() => handleThemeChange('dark')}
              className={`flex-1 py-3 px-4 border rounded-lg flex flex-col items-center gap-2 transition-colors ${theme === 'dark' ? 'border-primary bg-primary-container text-primary' : 'border-border bg-surface-canvas hover:border-primary/50 text-foreground'}`}
            >
              <div className="w-8 h-8 rounded-full bg-zinc-900 border border-zinc-700" />
              <span className="font-medium text-[14px]">Dark</span>
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
