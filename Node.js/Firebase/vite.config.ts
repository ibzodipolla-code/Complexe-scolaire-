import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  server: {
    port: 3000,
    strictPort: true,
    host: true,
    // Autorise l'accès via la passerelle de prévisualisation de l'atelier
    // (l'en-tête Host du proxy externe, ex. *.fcapp.run, sinon Vite bloque la requête).
    allowedHosts: true,
  },
});
