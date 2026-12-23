const js = require('@eslint/js');
const globals = require('globals');
const react = require('eslint-plugin-react');
const reactHooks = require('eslint-plugin-react-hooks');
const jasmine = require('eslint-plugin-jasmine');
const prettierRecommended = require('eslint-plugin-prettier/recommended');

module.exports = [
    {
        ignores: ['coverage/', 'dist/', 'public/', 'keyteki-json-data/', '**/*.ts']
    },
    js.configs.recommended,
    react.configs.flat.recommended,
    prettierRecommended,
    {
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'commonjs',
            parserOptions: {
                ecmaFeatures: { jsx: true }
            },
            globals: {
                ...globals.node,
                ...globals.browser
            }
        },
        settings: {
            react: { version: 'detect' }
        },
        linterOptions: {
            // ESLint 8 didn't report unused eslint-disable comments
            reportUnusedDisableDirectives: 'off'
        },
        rules: {
            'react/prop-types': 'off',
            // Overridden methods keep their base class's parameters even when they don't use them
            'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
            'prettier/prettier': 'warn'
        }
    },
    {
        files: ['**/*.mjs', '**/*.jsx', 'client/**/*.js', 'vite.config.*', 'index.js'],
        languageOptions: { sourceType: 'module' }
    },
    {
        files: ['client/**/*.{js,jsx,mjs}'],
        plugins: { 'react-hooks': reactHooks },
        rules: {
            // The two classic rules only: react-hooks 7's recommended set adds the React Compiler rules
            'react-hooks/rules-of-hooks': 'error',
            'react-hooks/exhaustive-deps': 'warn'
        }
    },
    {
        files: ['test/**/*.{js,mjs}'],
        plugins: { jasmine },
        languageOptions: {
            globals: {
                ...globals.jasmine,
                integration: 'readonly'
            }
        },
        rules: {
            'jasmine/no-focused-tests': 'error'
        }
    }
];
