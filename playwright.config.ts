import { defineConfig, devices } from '@playwright/test';

/**
 * The end-to-end tests run against the production build, served as GitHub Pages serves it (scripts/serve-dist.ts).
 * With BASE_URL set they run against that address instead, and start no server: the CI runs the `@smoke` tests that
 * way on the published page, after every deploy.
 */
const PORT = 4310;
const publishedUrl = process.env['BASE_URL'];

export default defineConfig({
  testDir: 'e2e',
  // A committed `test.only` would silently run one test.
  forbidOnly: true,
  fullyParallel: true,
  retries: 0,
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: publishedUrl ?? `http://127.0.0.1:${PORT}/glissando/`,
    testIdAttribute: 'data-automation',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'iphone', use: { ...devices['iPhone 15'] } },
  ],
  ...(publishedUrl
    ? {}
    : {
        webServer: {
          command: `node scripts/serve-dist.ts ${PORT}`,
          url: `http://127.0.0.1:${PORT}/glissando/`,
          reuseExistingServer: false,
        },
      }),
});
