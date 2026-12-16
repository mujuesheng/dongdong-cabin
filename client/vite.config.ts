import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const isStaticMode = process.env.VITE_STATIC_MODE === 'true';

export default defineConfig({
  base: isStaticMode ? './' : '/',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: isStaticMode ? 'dist-static' : 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/');
          if (norm.includes('/node_modules/')) {
            if (norm.includes('/node_modules/three/')) return 'vendor-three';
            if (norm.includes('/node_modules/katex/')) return 'vendor-katex';
            if (
              norm.includes('/node_modules/highlight.js/') ||
              norm.includes('/node_modules/lowlight/')
            ) {
              return 'vendor-highlight';
            }
            if (
              norm.includes('/node_modules/react-router') ||
              norm.includes('/node_modules/@remix-run/')
            ) {
              return 'vendor-router';
            }
            if (norm.includes('/node_modules/lucide-react/')) return 'vendor-icons';
            return 'vendor-core';
          }
          return undefined;
        },
      },
    },
  },
});
