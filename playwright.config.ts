import { defineConfig, devices } from '@playwright/test';
import { DATA_DIR, FOOTAGE, PORT } from './e2e/env';

/**
 * End-to-end tests drive the built web app on the real server, with no AI model connected and a
 * throwaway data directory. Build first: `npm run build`. Tests that need findings complete the
 * server's stored record from a fixture (e2e/seed.ts). With no model every unit check is stored
 * without one and counts, like every new project, against STORED_PER_DAY: the test server allows
 * as many of those a day as it allows checks.
 */
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

export default defineConfig({
  testDir: 'e2e',
  testMatch: /.*\.(e2e|setup)\.ts/,
  timeout: 45_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    // Software rendering, so 3D pages work on a machine with no GPU.
    launchOptions: { args: GL },
  },
  projects: [
    { name: 'laptop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } }, testIgnore: /live\./ },
    { name: 'phone', use: { ...devices['Pixel 7'] }, testMatch: /(layout|a11y|shell|start)\.e2e\.ts/ },
    // The live view needs a camera. Its footage is saved from the app by the setup project.
    { name: 'footage', use: { ...devices['Desktop Chrome'] }, testMatch: /live\.setup\.ts/ },
    {
      name: 'live',
      dependencies: ['footage'],
      testMatch: /live\.e2e\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
        permissions: ['camera'],
        launchOptions: {
          args: [
            ...GL,
            '--use-fake-ui-for-media-stream',
            '--use-fake-device-for-media-stream',
            `--use-file-for-fake-video-capture=${FOOTAGE}`,
          ],
        },
      },
    },
  ],
  webServer: {
    command: `node dist/server/server/index.js`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 30_000,
    env: { PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR, WEB_DIR: 'dist/web', MODEL_PROVIDER: 'none', GEMINI_API_KEY: '', ANTHROPIC_API_KEY: '', CHECKS_PER_IP_PER_HOUR: '500', CHECKS_PER_DAY: '5000', TEXT_PER_DAY: '5000', STORED_PER_DAY: '5000', NODE_ENV: 'production' },
  },
});
