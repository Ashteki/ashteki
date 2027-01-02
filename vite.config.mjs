import path from 'path';
import { createRequire } from 'module';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { sentryVitePlugin } from '@sentry/bundler-plugins/vite';

// The git commit hash (or VERSION env var). The client sends it to the lobby, which shows an
// "out of date" banner when it differs from the lobby's own version.
const VERSION = createRequire(import.meta.url)('./server/version.js').version;

export default defineConfig(({ mode }) => ({
    plugins: [
        react(),
        // Last, as it needs the others' output. Uploads the source maps to Sentry, so that client
        // errors show our code, and leaves them out of dist. Without the token (set on the lobby's
        // Render service) it makes and uploads none.
        sentryVitePlugin({
            org: 'ashteki',
            project: 'ashteki',
            authToken: process.env.SENTRY_AUTH_TOKEN,
            // the name the client and servers report errors under, not the full commit hash
            release: { name: VERSION || undefined },
            telemetry: false
        })
    ],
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
    css: {
        preprocessorOptions: {
            scss: {
                // Bootstrap 5 still uses @import, global functions and the old colour functions,
                // which Sass now warns about, again for each stylesheet that imports it. Silence
                // the warnings from dependencies, and the @import one for our own stylesheets:
                // they can't move to @use while Bootstrap's variables are overridden by @import.
                quietDeps: true,
                silenceDeprecations: ['import']
            }
        }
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
