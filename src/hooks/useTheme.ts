import { useEffect, useState } from 'react';

export function useTheme() {
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = localStorage.getItem('ujianaman_theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add('dark');
      localStorage.setItem('ujianaman_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('ujianaman_theme', 'light');
    }
  }, [dark]);

  return { dark, toggleTheme: () => setDark((prev) => !prev) };
}
