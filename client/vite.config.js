import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Build into <repo>/dist so Vercel finds it at the default output directory.
  build: { outDir: '../dist', emptyOutDir: true },
  server: {
    port: 5173,
    // Same-origin in dev: the HTTP-only auth cookie just works.
    proxy: { '/api': { target: process.env.VITE_API_TARGET || 'http://localhost:5000', changeOrigin: true } },
  },
});
