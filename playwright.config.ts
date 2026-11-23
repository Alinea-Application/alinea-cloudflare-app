import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? 'list' : [['html', { open: 'never' }], ['list']],
  
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL: process.env.PLAYWRIGHT_TEST_BASE_URL || 'http://localhost:5173',
    trace: 'on-first-retry',
  },

  projects: [
    {
      name: 'chromium',
      use: { 
        ...devices['Desktop Chrome'],
        channel: 'chrome' // Falls back to your local Google Chrome
      },
    },
    // You can add 'firefox' and 'webkit' here later if needed
  ],

  /* Only run local web server if we are NOT using a Preview URL (e.g. local dev) */
  ...(process.env.PLAYWRIGHT_TEST_BASE_URL
    ? {}
    : {
        webServer: [
          {
            command: 'npm run dev --workspace server',
            url: 'http://localhost:8787',
            reuseExistingServer: !process.env.CI,
            timeout: 120 * 1000,
          },
          {
            command: 'npm run dev --workspace client',
            url: 'http://localhost:5173',
            reuseExistingServer: !process.env.CI,
            timeout: 120 * 1000,
            env: {
              VITE_API_URL: 'http://localhost:8787',
            },
          },
        ],
      }),
});
