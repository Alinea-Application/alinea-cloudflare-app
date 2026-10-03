import { useEffect, useState } from 'react';
import { Button } from './ui/button';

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
    <div className="flex items-center gap-1 bg-surface border border-border rounded-lg p-1">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setTheme('light')}
        className={`h-7 px-2 py-1 rounded text-[12px] font-medium transition-colors ${
          theme === 'light' ? 'bg-surface-highest text-foreground shadow-sm' : 'text-secondary-foreground hover:text-foreground hover:bg-surface-canvas'
        }`}
      >
        Light
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setTheme('dark')}
        className={`h-7 px-2 py-1 rounded text-[12px] font-medium transition-colors ${
          theme === 'dark' ? 'bg-surface-highest text-foreground shadow-sm' : 'text-secondary-foreground hover:text-foreground hover:bg-surface-canvas'
        }`}
      >
        Dark
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setTheme('system')}
        className={`h-7 px-2 py-1 rounded text-[12px] font-medium transition-colors ${
          theme === 'system' ? 'bg-surface-highest text-foreground shadow-sm' : 'text-secondary-foreground hover:text-foreground hover:bg-surface-canvas'
        }`}
      >
        System
      </Button>
    </div>
  );
}
