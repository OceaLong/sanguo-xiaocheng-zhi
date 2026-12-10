import js from '@eslint/js';
import {defineConfig} from 'eslint/config';
import globals from 'globals';

export default defineConfig([
  {
    files: ['**/*.{js,mjs}'],
    extends: [js.configs.recommended],
    languageOptions: {ecmaVersion: 2022, sourceType: 'module'},
  },
  {
    files: ['web/**/*.js'],
    ignores: ['web/domain/**'],
    languageOptions: {globals: globals.browser},
  },
  {
    // UI copy uses full-width spaces between Chinese phrases in template literals.
    files: ['web/ui/**/*.js', 'web/native/**/*.js'],
    rules: {'no-irregular-whitespace': ['error', {skipTemplates: true}]},
  },
  {
    files: ['web/domain/**/*.js'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['**/ui/**', '**/native/**', '**/platform/**'],
          message: 'Keep campaign rules independent of UI, native bridges and storage.',
        }],
      }],
    },
  },
  {
    files: ['tools/**/*.{js,mjs}', 'tests/**/*.{js,mjs}', 'eslint.config.js'],
    languageOptions: {globals: globals.nodeBuiltin},
  },
  {
    // These Node runners pass callbacks to Playwright for execution in the page.
    files: ['tests/*.browser.mjs', 'tools/verify-campaign-journey.mjs'],
    languageOptions: {globals: globals.browser},
  },
]);
