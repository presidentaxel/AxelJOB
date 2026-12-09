import { defineConfig, devices } from '@playwright/test';

/**
 * E2E : démarre Vite en local avec un Supabase et un backend factices
 * (URL en .e2e.test, simulées dans les tests via page.route : rien de réel).
 * Port dédié et jamais de réutilisation d'un serveur existant, pour ne pas
 * tomber sur un `npm run dev` branché sur la vraie base.
 */
const PORT = 5179;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', testIgnore: /mobile\//, use: { ...devices['Desktop Chrome'] } },
    {
      // Parcours principal sur téléphone (AXE-1306) : 390 × 844 (iPhone), Chromium seul.
      name: 'mobile',
      testMatch: /mobile\/.*\.spec\.js/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 3,
      },
    },
  ],
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      VITE_SUPABASE_URL: 'http://supabase.e2e.test',
      VITE_SUPABASE_ANON_KEY: 'e2e-anon-key',
      VITE_API_URL: 'http://api.e2e.test',
      VITE_SENTRY_DSN: '',
      VITE_AXEL_GTM_ID: '',
    },
  },
});
