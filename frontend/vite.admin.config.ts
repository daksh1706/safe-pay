/// <reference types="vitest" />
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Separate Vite config for the Admin Console (port 5174).
// Entry point: admin.html → src/admin/main.tsx → src/admin/AppAdmin.tsx
//
// KEY: appType: 'mpa' + server.rewrites makes the dev server serve
//      admin.html for every route, instead of falling back to index.html.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  appType: 'mpa',           // multi-page mode: Vite won't auto-fallback to index.html
  server: {
    port: 5174,
    open: '/admin.html',    // open the right page on startup
    fs: {
      strict: false,
    },
  },
  build: {
    rollupOptions: {
      input: 'admin.html',
      output: {
        dir: 'dist-admin',
      },
    },
  },
})
