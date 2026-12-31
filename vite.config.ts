import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Relative paths, so the build works at a domain root or in a sub-folder.
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt', // never reload by itself in the middle of a workout
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: 'Gym Logger',
        short_name: 'Gym',
        description: 'Offline personal gym log',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        background_color: '#101413',
        theme_color: '#101413',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,webmanifest}'] },
    }),
  ],
})
