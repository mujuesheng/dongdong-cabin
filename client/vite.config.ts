import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const appTarget = (process.env.VITE_APP_TARGET || 'web').trim().toLowerCase();
const isOfflineBundle =
  process.env.VITE_STATIC_MODE === 'true' ||
  appTarget === 'steam' ||
  appTarget === 'mobile-game' ||
  appTarget === 'mobile-study';

const outDirByTarget: Record<string, string> = {
  web: process.env.VITE_STATIC_MODE === 'true' ? 'dist-static' : 'dist',
  steam: 'dist-steam',
  'mobile-game': 'dist-mobile-game',
  'mobile-study': 'dist-mobile-study',
};

export default defineConfig({
  base: isOfflineBundle ? './' : '/',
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
    outDir: outDirByTarget[appTarget] ?? 'dist',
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
              norm.includes('/node_modules/react-router') ||
              norm.includes('/node_modules/@remix-run/')
            ) {
              return 'vendor-router';
            }
            if (norm.includes('/node_modules/lucide-react/')) return 'vendor-icons';
            if (
              norm.includes('/node_modules/react/') ||
              norm.includes('/node_modules/react-dom/') ||
              norm.includes('/node_modules/scheduler/')
            ) {
              return 'vendor-core';
            }
            return undefined;
          }
          if (
            norm.includes('/src/lib/dungeonBgm') ||
            norm.includes('/src/lib/weaponSfx')
          ) {
            return 'dungeon-audio';
          }
          if (
            norm.includes('/src/lib/dungeonBossCatalog24') ||
            norm.includes('/src/lib/dungeonBossEngine')
          ) {
            return 'dungeon-boss';
          }
          if (
            norm.includes('/src/lib/modularHdSprites') ||
            norm.includes('/src/lib/weaponSignatureVfx') ||
            norm.includes('/src/lib/pixelfxKineticVfx')
          ) {
            return 'dungeon-vfx';
          }
          return undefined;
        },
      },
    },
  },
});
