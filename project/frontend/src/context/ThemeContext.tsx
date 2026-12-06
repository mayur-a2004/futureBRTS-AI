import { createContext, useContext, useEffect, useState, useMemo, useCallback } from "react";

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export interface ThemeContextType {
  theme: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function resolveTheme(theme: ThemeMode): 'light' | 'dark' {
  if (theme === 'system') {
    return getSystemTheme();
  }
  return theme;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'system';
    const saved = localStorage.getItem('FutureBRTS_theme') as ThemeMode | null;
    return (saved as ThemeMode) || 'system';
  });

  const resolvedTheme = useMemo(() => resolveTheme(theme), [theme]);

  useEffect(() => {
    const root = window.document.documentElement;

    // Remove all previous theme classes
    root.classList.remove('theme-light', 'theme-dark', 'theme-future');

    // Apply resolved theme
    const resolved = resolveTheme(theme);
    root.classList.add(`theme-${resolved}`);

    // Update meta theme-color for mobile browsers
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', resolved === 'dark' ? '#0a0a0f' : '#ffffff');
    }

    // Update CSS custom properties for theme
    document.documentElement.style.setProperty('--theme-bg', resolved === 'dark' ? '#0a0a0f' : '#ffffff');
    document.documentElement.style.setProperty('--theme-text', resolved === 'dark' ? '#f8fafc' : '#0a0a0f');
    document.documentElement.style.setProperty('--theme-primary', '#4f46e5');
    document.documentElement.style.setProperty('--theme-primary-hover', '#4338ca');
    document.documentElement.style.setProperty('--theme-muted', resolved === 'dark' ? '#64748b' : '#64748b');

    localStorage.setItem('FutureBRTS_theme', theme);
    localStorage.setItem('FutureBRTS_resolvedTheme', resolved);
  }, [theme]);

  // Listen for system theme changes
  useEffect(() => {
    if (theme !== 'system') return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      // Force re-render to update resolved theme
      localStorage.setItem('FutureBRTS_resolvedTheme', e.matches ? 'dark' : 'light');
      // Force re-render by dispatching storage event
      window.dispatchEvent(new StorageEvent('storage', {
        key: 'FutureBRTS_theme',
        newValue: theme,
        oldValue: theme
      }));
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [theme]);

  // Listen for storage changes from other tabs
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'FutureBRTS_theme' && e.newValue) {
        setTheme(e.newValue as ThemeMode);
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setTheme = (newTheme: ThemeMode) => {
    setThemeState(newTheme);
  };

  const toggleTheme = useCallback(() => {
    setThemeState(prev => {
      if (prev === 'light') return 'dark';
      if (prev === 'dark') return 'system';
      return 'light';
    });
  }, []);

  const value = useMemo(() => ({
    theme,
    resolvedTheme: resolveTheme(theme),
    setTheme,
    toggleTheme
  }), [theme]);

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}

export function useResolvedTheme(): 'light' | 'dark' {
  const { resolvedTheme } = useTheme();
  return resolvedTheme;
}

export function useSystemTheme(): 'light' | 'dark' {
  return useMemo(() => getSystemTheme(), []);
}