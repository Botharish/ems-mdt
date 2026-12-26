import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// FiveM's built-in browser is Chromium 103, and it loads files relative to the page.
export default defineConfig({
  base: './',
  plugins: [react()],
  // The tablet shows its own message for a page that fails, so the full-screen error overlay is off.
  server: { port: 5174, strictPort: true, host: 'localhost', hmr: { overlay: false } },
  build: { target: 'chrome103', cssTarget: 'chrome103', outDir: 'dist', emptyOutDir: true },
});
