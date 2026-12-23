import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/pwa',
  use: {
    baseURL: 'http://127.0.0.1:4174',
    browserName: 'webkit',
    viewport: { width: 1280, height: 900 },
  },
  webServer: {
    command: 'node tests/pwa/server.mjs',
    url: 'http://127.0.0.1:4174',
    reuseExistingServer: false,
  },
});
