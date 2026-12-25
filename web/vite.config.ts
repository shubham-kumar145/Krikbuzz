import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
const api = `http://localhost:${process.env.PORT || 4000}`;
export default defineConfig({
  root: import.meta.dirname, plugins: [react(), tailwindcss()],
  server: { port: 5173, proxy: { '/api': api, '/ws': { target: api, ws: true } } },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 700, assetsInlineLimit: 0 },
});
