import path from 'node:path';
import { fileURLToPath } from 'node:url';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import jsdoc from 'eslint-plugin-jsdoc';
import jsxA11y from 'eslint-plugin-jsx-a11y';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const frontendTests = [
  'apps/frontend/src/**/*.test.{ts,tsx}',
  'apps/frontend/src/test/**/*.{ts,tsx}',
];

const sharedRules = {
  '@typescript-eslint/no-explicit-any': 'error',
  '@typescript-eslint/no-unused-vars': [
    'error',
    { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
  ],
  '@typescript-eslint/no-empty-object-type': 'error',
  '@typescript-eslint/no-require-imports': 'error',
  'no-console': 'off',
};

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
      '**/playwright-report/**',
      'apps/frontend/src/generated/**',
      'vendor/**',
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: [
      'apps/e2e/**/*.{ts,tsx}',
      'packages/shared/**/*.{ts,tsx}',
      'packages/live-map-geometry/**/*.{ts,tsx}',
    ],
    rules: sharedRules,
  },
  {
    extends: [
      js.configs.recommended,
      ...tseslint.configs.strictTypeChecked,
      ...tseslint.configs.stylisticTypeChecked,
      jsxA11y.flatConfigs.recommended,
    ],
    files: ['apps/frontend/src/**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: path.join(repoRoot, 'apps/frontend'),
      },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      jsdoc,
    },
    settings: {
      jsdoc: {
        mode: 'typescript',
      },
    },
    rules: {
      ...sharedRules,
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      // Older cases are counted in eslint-suppressions.json.
      // scripts/ci/check_eslint_suppressions.py keeps that list from growing.
      'max-lines': ['error', { max: 300 }],
      'max-lines-per-function': ['error', { max: 60, skipComments: true }],
      complexity: ['error', 10],
      // `() => setOpen(true)` is fine; a returned void elsewhere is not.
      '@typescript-eslint/no-confusing-void-expression': [
        'error',
        { ignoreArrowShorthand: true },
      ],
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        { allowNumber: true },
      ],
      // `name || 'Unknown'` also replaces an empty text, which is often the point.
      '@typescript-eslint/prefer-nullish-coalescing': [
        'error',
        { ignorePrimitives: { string: true } },
      ],
      // It asks for `value!`, which no-non-null-assertion forbids.
      '@typescript-eslint/non-nullable-type-assertion-style': 'off',
      // Text from reports or users must never become HTML.
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "AssignmentExpression[left.property.name=/^(innerHTML|outerHTML)$/], CallExpression[callee.property.name='insertAdjacentHTML'], CallExpression[callee.object.name='document'][callee.property.name=/^write(ln)?$/], JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message:
            'Build elements or use textContent, so that text cannot run as HTML.',
        },
      ],
      // EV-adr048-doc-linters (TC-EVDOC-009) — presence via eslint-plugin-jsdoc.
      // Executable @example remains enforced by scripts/docs/check_docs_ts.mjs + harness.
      'jsdoc/require-jsdoc': [
        'error',
        {
          publicOnly: false,
          require: {
            FunctionDeclaration: true,
            MethodDefinition: true,
            ClassDeclaration: true,
            ArrowFunctionExpression: false,
            FunctionExpression: false,
            ClassExpression: false,
          },
          contexts: [
            'TSMethodSignature',
            'MethodDefinition',
            'ClassDeclaration',
            'FunctionDeclaration',
          ],
          checkConstructors: false,
          checkGetters: true,
          checkSetters: true,
        },
      ],
      'jsdoc/require-description': [
        'error',
        {
          contexts: ['any'],
        },
      ],
    },
  },
  {
    // Tests: no type rules about style, but every promise must be awaited.
    extends: [tseslint.configs.disableTypeChecked],
    files: frontendTests,
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: path.join(repoRoot, 'apps/frontend'),
      },
    },
    rules: {
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/no-empty-function': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      'jsdoc/require-jsdoc': 'off',
      'jsdoc/require-description': 'off',
      'max-lines-per-function': 'off',
      'no-restricted-syntax': 'off',
    },
  },
);
