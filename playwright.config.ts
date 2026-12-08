import { defineConfig, devices } from '@playwright/test';

// Playwright probes its local server over HTTP before launching the browser.
const noProxy = process.env.no_proxy || process.env.NO_PROXY || '';
process.env.no_proxy = process.env.NO_PROXY = [noProxy, 'localhost', '127.0.0.1', '[::1]'].filter(Boolean).join(',');

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3100';
const channel = process.env.PLAYWRIGHT_CHANNEL;
export default defineConfig({
  testDir: './tests/browser',
  use: { ...devices['Desktop Chrome'], baseURL, channel, trace: 'retain-on-failure' },
  webServer: process.env.PLAYWRIGHT_BASE_URL ? undefined : {
    command: 'npm run dev -- --hostname 127.0.0.1 --port 3100',
    url: baseURL, timeout: 90000,
    env: { GEMINI_API_KEY: '' },
  },
});
