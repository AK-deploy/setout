import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'shared/**/*.test.ts',
      'server/**/*.test.ts',
      'web/src/**/*.test.ts',
      'eval/**/*.test.ts',
      'scripts/**/*.test.ts',
    ],
    exclude: ['**/node_modules/**', '.claude/**', 'e2e/**', 'dist/**'],
    environment: 'node',
    // The picture tests draw and decode real images; on a small or busy machine one can take longer than
    // the default five seconds without anything being wrong.
    testTimeout: 30_000,
  },
});
