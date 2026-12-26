import { defineConfig } from 'vitest/config';

export default defineConfig( {
    test: {
        environment: 'jsdom',
        globals: true,
        setupFiles: [ './vitest.setup.js' ],
        include: [ 'src/**/__tests__/**/*.test.{js,jsx,ts,tsx}' ],
        coverage: {
            provider: 'v8',
            include: [ 'src/**/*.{js,jsx,ts,tsx}' ],
            exclude: [ 'src/**/__tests__/**' ],
            reporter: [ 'text', 'lcov' ],
        },
    },
} );
