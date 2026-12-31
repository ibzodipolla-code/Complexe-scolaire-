import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/**/*', 'node_modules/**/*'] },
  {
    files: ['src/**/*.js', 'server/**/*.js', 'tests/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      ...js.configs.recommended.rules,
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
];
