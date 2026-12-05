// Build pentru varianta publicată ca pagină (previzualizare, fără Supabase).
// Nu atinge build-ul real: `npm run build` folosește vite.config.ts.
//   npx vite build --config vite.config.demo.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

export default defineConfig({
  root: path.resolve(__dirname, 'demo'),
  base: './',
  plugins: [react()],
  resolve: {
    alias: [
      // orice import de `.../lib/supabaseClient` ajunge la clientul fals
      {
        find: /^.*\/lib\/supabaseClient$/,
        replacement: path.resolve(__dirname, 'demo/supabaseClient.ts'),
      },
    ],
  },
  build: {
    outDir: path.resolve(__dirname, 'dist-demo'),
    emptyOutDir: true,
  },
})
