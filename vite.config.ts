import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages: https://velfonti.github.io/warikan-app/
export default defineConfig({
  base: '/warikan-app/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'わりかん',
        short_name: 'わりかん',
        description: '2人の割り勘を簡単に管理するアプリ',
        lang: 'ja',
        start_url: '/warikan-app/',
        scope: '/warikan-app/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#E9EDF2',
        theme_color: '#E9EDF2',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/warikan-app/index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
