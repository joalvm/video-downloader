// @ts-check
import eslint from '@eslint/js';
import { defineConfig } from 'eslint/config';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
    {
        ignores: ['build/**', 'node_modules/**', 'storage/**', 'eslint.config.mjs'],
    },
    eslint.configs.recommended,
    tseslint.configs.recommendedTypeChecked,
    eslintPluginPrettierRecommended,
    {
        languageOptions: {
            globals: {
                ...globals.node,
            },
            ecmaVersion: 'latest',
            sourceType: 'module',
            parserOptions: {
                projectService: true,
                tsconfigRootDir: import.meta.dirname,
            },
        },
    },
    {
        rules: {
            '@typescript-eslint/no-explicit-any': 'off',
            '@typescript-eslint/no-unsafe-assignment': 'off',
        },
    },
    {
        // Browser scripts (no bundler): plain JS loaded with <script>, globals shared between files.
        files: ['public/static/js/**/*.js'],
        extends: [tseslint.configs.disableTypeChecked],
        languageOptions: {
            sourceType: 'script',
            globals: {
                ...globals.browser,
                lucide: 'readonly',
                notify: 'readonly',
                libraryCache: 'readonly',
            },
            parserOptions: {
                projectService: false,
            },
        },
        rules: {
            '@typescript-eslint/no-unused-vars': ['error', { varsIgnorePattern: '^(notify|libraryCache)$' }],
            'no-redeclare': 'off',
        },
    },
    {
        // node:test describe/it return promises that the runner handles.
        files: ['**/*.test.ts'],
        rules: {
            '@typescript-eslint/no-floating-promises': 'off',
        },
    },
);
