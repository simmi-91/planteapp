import { useEffect, useState } from 'react';

// Lyst/mørkt tema per enhet (localStorage). «system» følger innstillingen på enheten.
// index.html setter data-theme før første tegning; her holdes det oppdatert.

export type Theme = 'system' | 'light' | 'dark';

const KEY = 'theme';
const media = () => matchMedia('(prefers-color-scheme: dark)');

function stored(): Theme {
  try {
    const t = localStorage.getItem(KEY);
    return t === 'light' || t === 'dark' ? t : 'system';
  } catch {
    return 'system';
  }
}

function apply(theme: Theme) {
  const dark = theme === 'dark' || (theme === 'system' && media().matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(stored);

  useEffect(() => apply(theme), [theme]);

  const choose = (t: Theme) => {
    try {
      if (t === 'system') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, t);
    } catch {
      // Uten lagring gjelder valget til siden lastes på nytt
    }
    setTheme(t);
  };
  return [theme, choose] as const;
}

/** Følger systemet når brukeren ikke har valgt selv. Kalles én gang ved oppstart. */
export function watchSystemTheme() {
  media().addEventListener('change', () => {
    if (stored() === 'system') apply('system');
  });
}
