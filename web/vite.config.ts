import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Digital Campus',
        short_name: 'Campus',
        start_url: '/',
        display: 'standalone',
        theme_color: '#4F46E5',
        background_color: '#FFFFFF',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  // The `npm run share` tunnel hosts (Vite refuses unknown Host headers); `vite preview` inherits both settings.
  server: { proxy: { '/api': 'http://localhost:3000' }, allowedHosts: ['.trycloudflare.com', '.lhr.life'] },
});
