import '@fontsource/hind/400';
import '@fontsource/hind/500';
import '@fontsource/hind/600';
import '@fontsource/hind/700';
import '@fontsource/big-shoulders-display/700';
import '@fontsource/big-shoulders-display/800';
import './style.css';
import './lib/theme.ts';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { SessionProvider } from './lib/hooks.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SessionProvider>
      <App />
    </SessionProvider>
  </StrictMode>,
);
if ('serviceWorker' in navigator && import.meta.env.PROD)
  addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
