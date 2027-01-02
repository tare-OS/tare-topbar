// SPDX-License-Identifier: GPL-3.0-or-later
// Part of Tare Topbar. Copyright (C) 2026 Miguel Mariz.

// Finds mistakes. No rule here is about how the code is laid out.

import js from '@eslint/js';

// Copied from other projects, and kept as their authors wrote them. Each of the blocks for them below turns
// off only what their code would have to be rewritten for. What finds bugs, such as no-undef, stays on.
const COPIED = ['src/tray/**/*.js', 'src/hide/**/*.js', 'src/bluetooth/**/*.js'];

// The text of these is evaluated inside GNOME Shell (in_shell in tools/try/lib.sh). They are not modules.
const IN_SHELL = ['tools/try/in-shell/*.js'];

const SETTINGS_WINDOW = ['prefs.js', 'src/prefs/**/*.js', 'src/*/preferences/**/*.js'];

const UNUSED_ON_PURPOSE = '^_';

const readonly = (...names) => Object.fromEntries(names.map(name => [name, 'readonly']));

export default [
    { ignores: ['build/', 'node_modules/'] },
    js.configs.recommended,
    {
        languageOptions: {
            // What GJS gives every file.
            globals: readonly(
                'ARGV', 'TextDecoder', 'TextEncoder', 'console', 'imports', 'log', 'logError', 'print', 'printerr',
                'clearInterval', 'clearTimeout', 'setInterval', 'setTimeout',
            ),
        },
        rules: {
            'array-callback-return': 'error',
            'eqeqeq': 'error',
            'no-constructor-return': 'error',
            'no-implied-eval': 'error',
            'no-new-wrappers': 'error',
            'no-self-compare': 'error',
            'no-shadow-restricted-names': 'error',
            'no-template-curly-in-string': 'error',
            'no-throw-literal': 'error',
            'no-unmodified-loop-condition': 'error',
            'no-unreachable-loop': 'error',
            'no-unused-vars': ['error', {
                argsIgnorePattern: UNUSED_ON_PURPOSE,
                caughtErrorsIgnorePattern: UNUSED_ON_PURPOSE,
                destructuredArrayIgnorePattern: UNUSED_ON_PURPOSE,
                varsIgnorePattern: UNUSED_ON_PURPOSE,
            }],
        },
    },
    {
        // GNOME Shell's own object. The settings window is another program and does not have it.
        files: ['extension.js', 'src/**/*.js', ...IN_SHELL],
        ignores: SETTINGS_WINDOW,
        languageOptions: { globals: readonly('global') },
    },
    {
        files: IN_SHELL,
        languageOptions: {
            sourceType: 'script',
            parserOptions: { ecmaFeatures: { globalReturn: true } },
            globals: readonly('Main'),
        },
    },
    {
        files: COPIED,
        // Their comments turn off rules that only their own projects use.
        linterOptions: { reportUnusedDisableDirectives: 'off' },
        rules: {
            'no-unused-vars': 'off',
            'no-useless-assignment': 'off',
        },
    },
    {
        // Hide Top Bar compares with == throughout. None of it mixes types, apart from the checks against null.
        files: ['src/hide/**/*.js'],
        rules: {
            'eqeqeq': 'off',
            'no-prototype-builtins': 'off',
        },
    },
    {
        // The "if(false)" in front of its debug messages.
        files: ['src/hide/convenience.js'],
        rules: { 'no-constant-condition': 'off' },
    },
    {
        // Its check for a second settings manager looks at a variable that nothing sets, so it never stops one.
        files: ['src/tray/settingsManager.js'],
        rules: { 'no-unassigned-vars': 'off' },
    },
];
