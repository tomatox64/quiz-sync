import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative base ensures GitLab Pages subpath (/<repo>/) and local preview both work cleanly
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
