import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { handleDashboardApi, store } from './server/dashboard-api.mjs'
import { handleSystemRoute, isSystemRoute } from './server/system-routes.mjs'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'local-dashboard-api',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const pathname = req.url?.split('?')[0] ?? ''
          if (pathname === '/api/dashboard') handleDashboardApi(req, res)
          else if (isSystemRoute(pathname)) handleSystemRoute(req, res, store, pathname)
          else next()
        })
      },
    },
  ],
  server: {
    watch: {
      ignored: ['**/data/dashboard.md', '**/data/dashboard.md.tmp'],
    },
  },
  test: {
    environment: 'node',
    include: [
      'src/**/*.test.{ts,tsx}',
      'scripts/**/*.test.mjs',
      'server/**/*.test.mjs',
      'shared/**/*.test.ts',
      'client/src/**/*.test.ts',
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'json-summary', 'lcov'],
      reportsDirectory: 'build/coverage',
      // Code files only: this provider also reads each uncovered file that matches.
      include: ['{src,scripts,server,client/src}/**/*.{js,mjs,ts,tsx}', 'shared/validate.mjs'],
      exclude: ['**/*.test.*'],
    },
  },
})
