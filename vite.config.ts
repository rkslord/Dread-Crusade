import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths work under https://user.github.io/<repo>/ and inside Tauri.
  base: './',
  build: { chunkSizeWarningLimit: 1600 },
});
