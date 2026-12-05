import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

const WEB_AWESOME_TAG_PREFIX = 'wa-'
// The manifest needs a literal color: the light page background of the Web Awesome Default theme
// (--wa-color-surface-lowered = --wa-color-gray-95). Keep in sync with index.html theme-color.
const APP_BACKGROUND_COLOR = '#f1f2f3'

export default defineConfig({
  plugins: [
    vue({
      template: {
        compilerOptions: {
          isCustomElement: (tag) => tag.startsWith(WEB_AWESOME_TAG_PREFIX),
        },
      },
    }),
    VitePWA({
      registerType: 'autoUpdate',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      includeAssets: [
        'icons/icon.svg',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/icon-maskable-192.png',
        'icons/icon-maskable-512.png',
      ],
      manifest: {
        name: 'Flashcards',
        short_name: 'Flashcards',
        description: 'AI-assisted flashcards for learning English vocabulary',
        theme_color: APP_BACKGROUND_COLOR,
        background_color: APP_BACKGROUND_COLOR,
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          // Full-bleed squares: Android crops them to the launcher's own shape instead of
          // shrinking the rounded icon onto a white plate.
          { src: '/icons/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
      },
    }),
  ],
  css: {
    preprocessorOptions: {
      scss: {
        additionalData: `$bp-mobile: 768px;`,
      },
    },
  },
  server: {
    proxy: {
      // Forward /api/* and /audio/* requests to the Node backend during development
      '/api': 'http://localhost:3030',
      '/audio': 'http://localhost:3030',
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'server/**/*.test.ts', 'shared/**/*.test.ts'],
    // Each test worker gets its own empty in-memory database instead of data/flashcards.db
    env: { FLASHCARDS_DB_PATH: ':memory:' },
    passWithNoTests: true,
  },
})
