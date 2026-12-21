import { defineConfig, devices } from '@playwright/test';

// End-to-end smoke test against a running stack: `docker compose up --build` from the repo root,
// then `npm run e2e`. URLs can be overridden for other setups.
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: process.env.E2E_WEB_URL ?? 'http://localhost:3000',
    locale: 'ar-DZ',
    trace: 'off',
    // Use a browser already on the machine if given (e.g. CI images with a preinstalled Chromium).
    launchOptions: process.env.E2E_CHROMIUM_PATH ? { executablePath: process.env.E2E_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
});
