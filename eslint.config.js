// ESLint flat config for the OrgDown monorepo.
// For more info, see https://github.com/storybookjs/eslint-plugin-storybook#configuration-flat-config-format
import storybook from 'eslint-plugin-storybook';

import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import noRawInteractionStyle from './eslint-rules/no-raw-interaction-style.mjs';

export default tseslint.config(
  {
    // Build output, dependencies and the docs-tooling virtualenv are never linted.
    ignores: [
      '**/dist/**',
      '**/storybook-static/**',
      '**/node_modules/**',
      '**/.venv/**',
    ],
  },
  {
    // @ts-expect-error temporary fix for https://github.com/jsx-eslint/eslint-plugin-jsx-a11y/issues/1035
    plugins: { 'jsx-a11y': jsxA11y },
    rules: {
      // @ts-expect-error temporary fix for https://github.com/jsx-eslint/eslint-plugin-jsx-a11y/issues/1035
      ...jsxA11y.configs.recommended.rules,
    },
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
    },
  },
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    plugins: {
      orgdown: {
        rules: {
          'no-raw-interaction-style': noRawInteractionStyle,
        },
      },
    },
    rules: {
      'orgdown/no-raw-interaction-style': 'error',
    },
  },
  {
    /*
     * `apps/web/src/test-fixtures` reads the corpus from disk with `node:fs`, so
     * importing it from application source would break every browser build. It
     * is a test-only reader; the development dataset reaches the same files
     * through Vite's `import.meta.glob`, not through this module.
     */
    files: ['apps/web/src/**/*.{ts,tsx}'],
    ignores: [
      'apps/web/src/**/*.test.{ts,tsx}',
      'apps/web/src/test-fixtures/**',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/test-fixtures', '@/test-fixtures/*'],
              message:
                'test-fixtures reads from disk with node:fs and is test-only. ' +
                'Import it from a .test.ts/.test.tsx file, or use import.meta.glob for browser data.',
            },
          ],
        },
      ],
    },
  },
  ...storybook.configs['flat/recommended'],
);
