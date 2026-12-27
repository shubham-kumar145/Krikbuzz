import { useEffect, useState } from 'react';

/** Light is the default. The choice is kept on this device only. */
export type Theme = 'light' | 'dark';
const KEY = 'krikbuzz-theme';
const read = (): Theme => {
  try {
    return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
};
const apply = (t: Theme) => {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0b1a12' : '#0a5c33');
};
apply(read()); // before the first paint, so the page doesn't flash

const subs = new Set<(t: Theme) => void>();
export function setTheme(t: Theme) {
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* private mode */
  }
  apply(t);
  subs.forEach((f) => f(t));
}
export function useTheme() {
  const [t, set] = useState(read);
  useEffect(() => {
    subs.add(set);
    return () => {
      subs.delete(set);
    };
  }, []);
  return t;
}
