import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig(({ mode }) => ({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      // "e2e" mode swaps Firebase for an in-memory fake, for browser smoke tests only.
      ...(mode === 'e2e' ? [{ find: '@/services/backend', replacement: path('./tests/e2e/fakeBackend.ts') }] : []),
      { find: '@', replacement: path('./src') },
    ],
  },
}));
