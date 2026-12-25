import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Относительные пути: собранный сайт работает из любой папки и с любого хостинга.
  base: './',
  plugins: [react(), tailwindcss()],
});
