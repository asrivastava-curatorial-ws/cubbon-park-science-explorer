import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// One build serves three targets: the Capacitor Android/iOS shells (which load
// dist/ from the app bundle), an installable PWA, and any static host.
// `base: './'` keeps every asset URL relative so the same dist/ works in all of them.
export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null, // registered by hand in src/lib/platform.ts, and only outside the native shells
      includeAssets: ['icons/*'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,webp,woff2,json,txt}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
      manifest: {
        name: 'Science in Cubbon Park',
        short_name: 'Cubbon Science',
        description: 'Spot it in the park, predict, play with the physics, then try the experiment yourself.',
        lang: 'en-IN',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#F3F6F1',
        theme_color: '#1B6B43',
        categories: ['education', 'science'],
        icons: [
          { src: 'icons/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  build: {
    target: ['chrome87', 'safari14'],
    assetsInlineLimit: 2048,
    chunkSizeWarningLimit: 900,
  },
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  test: {
    environment: 'happy-dom',
    include: ['tests/unit/**/*.test.ts'],
    setupFiles: ['tests/unit/setup.ts'],
  },
});
