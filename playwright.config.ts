import { defineConfig, devices } from '@playwright/test'

const testURL = process.env.ROOM27_TEST_URL
const baseURL = testURL ?? 'http://127.0.0.1:3177/'

export default defineConfig({
  testDir: './tests',
  expect: { timeout: 5000 },
  timeout: 60000,
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.ROOM27_CHROMIUM_PATH },
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' } },
  ],
  webServer: testURL ? undefined : {
    command: 'npm run dev -- --port 3177',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 60000,
  },
})
