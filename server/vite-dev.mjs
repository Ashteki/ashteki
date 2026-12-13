import path from 'path';
import { createServer as createViteServer } from 'vite';

export async function createViteMiddleware({ root }) {
    const vite = await createViteServer({
        root,
        server: {
            middlewareMode: true,
            // Vite's client reloads the page whenever its live-reload socket drops and comes
            // back, which phones do every time the browser goes into the background.
            // LIVE_RELOAD=0 turns the socket off, for testing on a phone (docs/mobile-testing.md).
            ...(process.env.LIVE_RELOAD === '0' && { ws: false })
        },
        appType: 'custom'
    });

    return {
        vite,
        templatePath: path.join(root, 'index.html')
    };
}
