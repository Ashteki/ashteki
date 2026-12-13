/* eslint-env node */

import './styles/index.scss';

if (import.meta.env.PROD) {
    import('./index.prod.jsx');
} else {
    import('./index.dev.jsx');
}

