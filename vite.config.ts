import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // GitHub Pages publica en usuario.github.io/gymmy/, no en la raíz del dominio.
  base: '/gymmy/',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // La versión nueva se descarga sola y espera a que la persona la acepte (src/app/update.ts).
      registerType: 'prompt',
      includeAssets: ['apple-touch-icon.png'],
      // Las letras y las ilustraciones también se guardan: en el gimnasio puede no haber señal.
      workbox: { globPatterns: ['**/*.{js,css,html,webp,woff2}'], importScripts: ['push.js'], clientsClaim: true },
      manifest: {
        name: 'Gymmy',
        short_name: 'Gymmy',
        description: 'Rutinas y registro de entrenamientos',
        lang: 'es',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0f1011',
        theme_color: '#0f1011',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    // Las pruebas corren sin nube, aunque haya un .env.local con datos reales.
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' },
    // Así importa los paquetes una Edge Function, que corre en Deno.
    alias: { 'npm:web-push@3.6.7': 'web-push' },
    include: ['src/**/*.test.ts'],
    passWithNoTests: true,
  },
})
