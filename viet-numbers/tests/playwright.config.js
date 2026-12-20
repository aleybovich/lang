// @ts-check
const { defineConfig, devices } = require('@playwright/test');

// The app is served over http by serve.js (the service worker does not run from file://).
const PORT = 4173;

module.exports = defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.js',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  webServer: {
    command: `node serve.js`,
    env: { PORT: String(PORT) },
    url: `http://localhost:${PORT}/viet-numbers/`,
    reuseExistingServer: !process.env.CI,
  },
  use: {
    baseURL: `http://localhost:${PORT}/viet-numbers/`,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Pixel 7'], browserName: 'chromium' } },
  ],
});
