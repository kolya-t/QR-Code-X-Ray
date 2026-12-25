import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths: the built site works from any folder and on any host.
  base: './',
  plugins: [react(), tailwindcss()],
});
