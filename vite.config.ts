import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base relativa: funciona igual en GitHub Pages (subcarpeta), Vercel o Netlify.
export default defineConfig({
  base: './',
  plugins: [react()],
});
