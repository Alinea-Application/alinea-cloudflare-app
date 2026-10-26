export type ThemeMode = 'light' | 'dark' | 'system';

export function getStoredTheme(): ThemeMode {
  try {
    return (localStorage.getItem('theme') as ThemeMode) || 'system';
  } catch {
    return 'system';
  }
}

export function applyTheme(theme: ThemeMode) {
  try {
    const root = document.documentElement;
    const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    root.classList.remove('light', 'dark');

    if (theme === 'system') {
      root.classList.add(isDark ? 'dark' : 'light');
    } else {
      root.classList.add(theme);
    }
  } catch (e) {
    console.error('Failed to apply theme', e);
  }
}

export function initThemeListener(): () => void {
  try {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = () => {
      const current = getStoredTheme();
      if (current === 'system') {
        applyTheme('system');
      }
    };
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  } catch {
    return () => {};
  }
}
