const wpPlugin = require( '@wordpress/eslint-plugin' );
const globals = require( 'globals' );

const testFiles = [
    '**/__tests__/**/*.{js,jsx,ts,tsx}',
    '**/*.test.{js,jsx,ts,tsx}',
];

module.exports = [
    {
        ignores: [
            '**/build/**',
            '**/node_modules/**',
            '**/vendor/**',
            'coverage/**',
            'public/**',
        ],
    },

    // ESLint only discovers .js/.mjs/.cjs by default.
    { files: [ '**/*.jsx', '**/*.ts', '**/*.tsx' ] },

    ...wpPlugin.configs.recommended,

    {
        languageOptions: {
            globals: globals.browser,
        },
        rules: {
            // @wordpress/* packages are WordPress externals, not bundled deps
            'import/no-unresolved': [ 'error', { ignore: [ '^@wordpress/' ] } ],
            // @wordpress/* packages are WordPress-provided externals; not bundled
            'import/no-extraneous-dependencies': [
                'error',
                {
                    devDependencies: true,
                    packageDir: [
                        '.',
                        './node_modules/@wordpress/icons',
                        './node_modules/@wordpress/env',
                    ],
                },
            ],
            // Allow @returns as alias for @return (both are valid JSDoc)
            'jsdoc/check-tag-names': [
                'error',
                { definedTags: [ 'returns' ] },
            ],
            // Allow console.error/warn for legitimate error reporting
            'no-console': [ 'error', { allow: [ 'error', 'warn' ] } ],
            // __experimentalUnitControl is the only option for this API;
            // no stable UnitControl exists in the WordPress runtime externals
            '@wordpress/no-unsafe-wp-apis': [
                'error',
                { '@wordpress/components': [ '__experimentalUnitControl' ] },
            ],
        },
    },

    {
        // TypeScript types already document params — @param is redundant
        files: [ '**/*.ts', '**/*.tsx' ],
        rules: {
            'jsdoc/require-param': 'off',
            'jsdoc/check-tag-names': 'off',
        },
    },

    // Vitest rules for unit tests; globals come from `test.globals` in
    // vitest.config.mjs.
    ...wpPlugin.configs[ 'test-unit' ].map( ( config ) => ( {
        ...config,
        files: testFiles,
    } ) ),
    {
        files: testFiles,
        languageOptions: {
            globals: {
                vi: 'readonly',
                describe: 'readonly',
                it: 'readonly',
                test: 'readonly',
                expect: 'readonly',
                beforeAll: 'readonly',
                beforeEach: 'readonly',
                afterAll: 'readonly',
                afterEach: 'readonly',
            },
        },
    },
];
