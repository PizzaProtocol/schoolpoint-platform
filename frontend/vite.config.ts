/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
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
