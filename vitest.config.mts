import angular from '@analogjs/vite-plugin-angular';
import { defineConfig } from 'vitest/config';

// Every spec runs in America/Los_Angeles, whatever the machine's zone: set here, in the main process, before Vitest
// starts its workers. A worker thread's `process.env` is a copy of the process's, so a `TZ` set inside a spec would not
// move the zone. West of UTC, a day written as UTC midnight shows as the day before if code moves it into local time.
process.env['TZ'] = 'America/Los_Angeles';

export default defineConfig({
  plugins: [angular()],
  // Vite resolves the `paths` aliases of tsconfig.json itself, like the Angular build and every other tool.
  resolve: { tsconfigPaths: true },
  // Angular's partially compiled framework bundles go through the plugin's transform, which runs the Angular linker:
  // externalized, @angular/common would throw "needs the JIT compiler".
  ssr: { noExternal: [/fesm2022/, /fesm2015/] },
  test: {
    globals: false,
    environment: 'jsdom',
    pool: 'vmThreads',
    setupFiles: ['src/test-setup.ts'],
    include: ['src/**/*.spec.ts'],
    // A committed `.only` would silently shrink the suite to one test: it fails the run instead.
    allowOnly: false,
    clearMocks: true,
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      reportsDirectory: 'coverage',
      include: ['src/app/**/*.ts'],
      // Barrels only re-export: they hold no logic to cover.
      exclude: ['src/app/**/index.ts'],
      // A ratchet, not a target: the measure of the first commit. Raise the floors as coverage grows, never lower them.
      thresholds: {
        statements: 100,
        branches: 100,
        functions: 100,
        lines: 100,
      },
    },
  },
});
