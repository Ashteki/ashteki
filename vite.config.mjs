import path from 'path';
import { createRequire } from 'module';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The git commit hash (or VERSION env var). The client sends it to the lobby, which shows an
// "out of date" banner when it differs from the lobby's own version.
const VERSION = createRequire(import.meta.url)('./server/version.js').version;

export default defineConfig(({ mode }) => ({
    plugins: [react()],
    resolve: {
        mainFields: ['browser', 'module', 'main'],
        alias: [
            {
                find: 'assets',
                replacement: path.resolve(__dirname, 'client/assets')
            }
        ]
    },
    define: {
        process: {
            env: {
                NODE_ENV: mode,
                VERSION: VERSION
            }
        },
        'process.env.NODE_ENV': JSON.stringify(mode),
        'process.env.VERSION': JSON.stringify(VERSION),
        'import.meta.env.VERSION': JSON.stringify(VERSION)
    },
    build: {
        outDir: 'dist',
        emptyOutDir: true,
        rollupOptions: {
            input: path.resolve(__dirname, 'index.html')
        }
    },
    publicDir: 'public'
}));
