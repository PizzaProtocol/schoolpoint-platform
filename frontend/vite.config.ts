/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'

/**
 * Brand logo as a data URI.
 *
 * The exported document must be self-contained: the PDF renderer opens the HTML
 * without a base URL and without network access, so every image has to be
 * inlined. The logo is a local project asset (`src/assets/Logo.png`), so it is
 * embedded at build time — no extra request and no external link in the PDF.
 */
const LOGO_MODULE_ID = 'virtual:schoolpoint-logo'
const RESOLVED_LOGO_MODULE_ID = `\0${LOGO_MODULE_ID}`

export const schoolPointLogoPlugin = {
  name: 'schoolpoint-logo-data-uri',
  resolveId(id: string) {
    if (id === LOGO_MODULE_ID) return RESOLVED_LOGO_MODULE_ID
    return null
  },
  load(id: string) {
    if (id !== RESOLVED_LOGO_MODULE_ID) return null
    const logoPath = fileURLToPath(new URL('./src/assets/Logo.png', import.meta.url))
    const dataUri = `data:image/png;base64,${readFileSync(logoPath).toString('base64')}`
    return `export default ${JSON.stringify(dataUri)};`
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), schoolPointLogoPlugin],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: process.env.VITE_API_BASE_URL || 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
  preview: {
    // TEMP DIAGNOSTIC ONLY (prod loop check): mirror dev /api proxy.
    // TODO: REMOVE after verification.
    port: 3002,
    proxy: {
      '/api': {
        target: process.env.VITE_API_BASE_URL || 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: true,
    // Unit tests only: Vitest runs *.test.* from src/ — never Playwright
    // *.spec.* (different runner API) and never browser-dependent
    // integration tests (they require a real browser / Playwright runner).
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: [
      ...configDefaults.exclude,
      'e2e/**',
      '**/e2e/**',
      '**/*.spec.{ts,tsx}',
      'src/features/document-export/integration/**',
    ],
  },
})
