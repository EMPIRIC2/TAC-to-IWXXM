/**
 * Narrow Vitest surface for scoped operator-instructions Stryker runs.
 */
import { defineConfig, mergeConfig } from 'vitest/config';

import base from './vitest.config';

export default mergeConfig(
  base,
  defineConfig({
    test: {
      include: [
        'src/utils/operatorInstructionsContent.test.ts',
        'src/app/components/ConvertHelpChecklist.test.tsx',
      ],
    },
  }),
);
