// ESLint flat config for the OrgDown monorepo.
// For more info, see https://github.com/storybookjs/eslint-plugin-storybook#configuration-flat-config-format
import storybook from 'eslint-plugin-storybook';

import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import jsxA11y from 'eslint-plugin-jsx-a11y';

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
  ...storybook.configs['flat/recommended'],
);
