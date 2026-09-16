import { defineConfig } from 'vitest/config';

/*
 * Only `src` holds tests.
 *
 * The shell's build output lands in `out/`, and Vitest's own default would run
 * a compiled `out/foo.test.js` as a test — which is how a stale build makes the
 * suite report twice as many tests, all of them passing, none of them the ones
 * anybody wrote. Excluding it here is what keeps the reported number honest.
 */
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    exclude: ['out/**', 'dist/**', 'node_modules/**'],
  },
});
