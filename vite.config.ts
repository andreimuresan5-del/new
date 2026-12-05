import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Adresa Supabase se coace în bundle la build. Dacă în .env.local a rămas o
// valoare de test, aplicația publicată nu are unde să se conecteze și nimeni
// nu se mai poate loga — iar asta se vede abia pe telefonul omului, nu aici.
// S-a întâmplat o dată: harness-ul de preview a rescris .env.local cu
// 127.0.0.1 și o cheie „dummy". Mai bine pică build-ul.
function opresteBuildCuAdreseDeTest(): Plugin {
  return {
    name: 'opreste-build-cu-adrese-de-test',
    apply: 'build',
    config(_, { mode }) {
      const env = loadEnv(mode, process.cwd(), 'VITE_')
      const url = env.VITE_SUPABASE_URL ?? ''
      const cheie = env.VITE_SUPABASE_ANON_KEY ?? ''
      const rele: string[] = []
      if (!url || /localhost|127\.0\.0\.1/.test(url)) rele.push(`VITE_SUPABASE_URL="${url}"`)
      if (!cheie || /dummy|test|placeholder/i.test(cheie)) rele.push('VITE_SUPABASE_ANON_KEY e de test sau lipsește')
      if (rele.length) {
        throw new Error(
          `Build oprit: ${rele.join(' și ')}.\n` +
          'Pune valorile reale în .env.local (vezi .env.example) înainte de a publica.',
        )
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    opresteBuildCuAdreseDeTest(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['pwa-icon.svg'],
      manifest: {
        name: 'Control Centru de Producție',
        short_name: 'Producție',
        description: 'Rețete, producție și loguri HACCP — Drunken Rat & Astur',
        theme_color: '#1f2937',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: 'pwa-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          {
            src: 'pwa-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg}'],
        cleanupOutdatedCaches: true,
        // Adresele agentului nu sunt pagini: service worker-ul n-are ce căuta
        // în ele și nu trebuie să le răspundă cu index.html.
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
})
