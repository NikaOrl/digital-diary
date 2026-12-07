import eslintReact from '@eslint-react/eslint-plugin';
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import { defineConfig } from 'eslint/config';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const typedFiles = [
  '*.{ts,tsx}',
  'src/**/*.{ts,tsx}',
  'supabase/functions/**/*.ts',
];

export default defineConfig([
  {
    ignores: [
      '.expo/**',
      'design/**',
      'dist/**',
      'supabase/.temp/**',
      '.husky/_/**',
    ],
  },
  {
    files: ['*.mjs', 'scripts/*.mjs'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['scripts/whisper-worker.mjs'],
    languageOptions: { globals: globals.worker },
  },
  {
    files: typedFiles,
    extends: [js.configs.recommended, tseslint.configs.recommended],
    plugins: { 'simple-import-sort': simpleImportSort },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_' },
      ],
      'simple-import-sort/imports': 'error',
      'simple-import-sort/exports': 'error',
      curly: ['error', 'all'],
      eqeqeq: ['error', 'always'],
      'no-console': 'error',
      'no-param-reassign': 'error',
      'one-var': ['error', 'never'],
      'object-shorthand': 'error',
      'prefer-template': 'error',
    },
  },
  {
    files: ['*.{ts,tsx}', 'src/**/*.{ts,tsx}'],
    languageOptions: {
      globals: { ...globals.browser, process: 'readonly', require: 'readonly' },
    },
    rules: {
      '@typescript-eslint/no-require-imports': [
        'error',
        { allow: ['\\.(png|jpg|jpeg|ttf)$'] },
      ],
    },
  },
  {
    files: ['*.tsx', 'src/**/*.{ts,tsx}'],
    plugins: { '@eslint-react': eslintReact },
    rules: {
      '@eslint-react/rules-of-hooks': 'error',
      '@eslint-react/exhaustive-deps': 'error',
      '@eslint-react/dom-no-dangerously-set-innerhtml': 'error',
    },
  },
  {
    files: ['supabase/functions/**/*.ts'],
    languageOptions: { globals: { ...globals.browser, Deno: 'readonly' } },
  },
  prettier,
]);
