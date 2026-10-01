import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark' | 'system';

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(
    (localStorage.getItem('theme') as Theme) || 'system'
  );

  useEffect(() => {
    const root = document.documentElement;
    const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

    root.classList.remove('light', 'dark');

    if (theme === 'system') {
      localStorage.removeItem('theme');
      if (isDark) {
        root.classList.add('dark');
      }
    } else {
      localStorage.setItem('theme', theme);
      root.classList.add(theme);
    }
  }, [theme]);

  return (
    <div className="flex items-center gap-2 bg-surface border border-border rounded-lg p-1">
      <button
        onClick={() => setTheme('light')}
        className={`px-2 py-1 rounded text-[12px] font-medium transition-colors ${
          theme === 'light' ? 'bg-surface-highest text-foreground shadow-sm' : 'text-secondary-foreground hover:text-foreground hover:bg-surface-canvas'
        }`}
      >
        Light
      </button>
      <button
        onClick={() => setTheme('dark')}
        className={`px-2 py-1 rounded text-[12px] font-medium transition-colors ${
          theme === 'dark' ? 'bg-surface-highest text-foreground shadow-sm' : 'text-secondary-foreground hover:text-foreground hover:bg-surface-canvas'
        }`}
      >
        Dark
      </button>
      <button
        onClick={() => setTheme('system')}
        className={`px-2 py-1 rounded text-[12px] font-medium transition-colors ${
          theme === 'system' ? 'bg-surface-highest text-foreground shadow-sm' : 'text-secondary-foreground hover:text-foreground hover:bg-surface-canvas'
        }`}
      >
        System
      </button>
    </div>
  );
}
