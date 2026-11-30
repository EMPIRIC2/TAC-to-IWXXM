/**
 * Scoped Stryker for operator Help content (evolve-auto content UX matrix).
 * Full FE dry-run times out locally; this config mutates only the content module
 * and runs the matching Vitest files.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  plugins: [
    require.resolve('@stryker-mutator/vitest-runner'),
    require.resolve('@stryker-mutator/typescript-checker'),
  ],
  packageManager: 'pnpm',
  testRunner: 'vitest',
  checkers: ['typescript'],
  tsconfigFile: 'tsconfig.json',
  vitest: {
    configFile: 'vitest.operator-instructions.config.ts',
    related: false,
  },
  mutate: ['src/utils/operatorInstructionsContent.ts'],
  ignorePatterns: ['dist', 'coverage', 'node_modules', 'tests', 'playwright-report', '.stryker-tmp'],
  reporters: ['clear-text', 'progress', 'json'],
  jsonReporter: { fileName: 'reports/mutation/operator-instructions.json' },
  timeoutMS: 60_000,
  dryRunTimeoutMinutes: 10,
  concurrency: 2,
  thresholds: { high: 80, low: 60, break: null },
  // Content module is mostly string literals; ignoreStatic keeps the dry-run
  // focused on killable mutants covered by the instruction Vitest suite.
  ignoreStatic: true,
  disableBail: false,
};
