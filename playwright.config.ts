import { defineConfig, devices } from '@playwright/test';
import { liveEnv } from './e2e/live-env.ts';

// Not 5173: that is the dashboard somebody works with.
const MOCK_PORT = Number(process.env['PW_MOCK_PORT'] ?? 4172);
const LIVE_PORT = Number(process.env['PW_LIVE_PORT'] ?? 4173);
/** Plays auth and the api's control endpoints for the live build (e2e/fake-auth.ts). */
const AUTH_PORT = Number(process.env['PW_AUTH_PORT'] ?? 4183);
const LIVE_API = process.env['LIVE_API'] === '1';

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list']],
  projects: LIVE_API
    ? [
        {
          name: 'live-api',
          testMatch: /live\.spec\.ts/,
          workers: 1,
          use: { ...devices['Desktop Chrome'], baseURL: liveEnv(process.env).dashboard },
        },
      ]
    : [
        {
          name: 'mock',
          testIgnore: /(a11y|history|layout|live|replay|session)\.spec\.ts/,
          use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${MOCK_PORT}` },
        },
        {
          name: 'live',
          testMatch: /(a11y|history|layout|replay|session)\.spec\.ts/,
          use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${LIVE_PORT}` },
        },
      ],
  webServer: LIVE_API ? [] : [
    {
      command: `node e2e/fake-auth.ts ${AUTH_PORT} http://localhost:${LIVE_PORT}`,
      url: `http://localhost:${AUTH_PORT}/healthz`,
      reuseExistingServer: false,
    },
    {
      command: `VITE_MOCK_MODE=true pnpm exec vite build && pnpm exec vite preview --strictPort --port ${MOCK_PORT}`,
      url: `http://localhost:${MOCK_PORT}`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: `VITE_MOCK_MODE=false VITE_WS_URL= VITE_API_BASE_URL=http://localhost:${AUTH_PORT} VITE_AUTH_URL=http://localhost:${AUTH_PORT} pnpm exec vite build --outDir dist-live && pnpm exec vite preview --outDir dist-live --strictPort --port ${LIVE_PORT}`,
      url: `http://localhost:${LIVE_PORT}`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
