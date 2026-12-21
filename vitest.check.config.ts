import { defineConfig } from 'vitest/config';

// The engine check is slow and never runs with `npm test`.
export default defineConfig({
  test: { include: ['checks/**/*.check.ts'] },
});
