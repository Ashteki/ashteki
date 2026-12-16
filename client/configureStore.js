import { configureStore as createStore } from '@reduxjs/toolkit';
import { addBreadcrumb } from '@sentry/browser';

import rootReducer from './redux/reducers';
import callAPIMiddleware from './redux/middleware/api-middleware.js';

// Records each action for Sentry error reports
const sentryReporter = () => (next) => (action) => {
    addBreadcrumb({
        message: action.type,
        category: 'redux action',
        level: 'info',
        data: {
            payload: action.payload
        }
    });
    return next(action);
};

export default function configureStore() {
    const store = createStore({
        reducer: rootReducer,
        middleware: (getDefaultMiddleware) => {
            const middleware = getDefaultMiddleware({
                // The state holds socket objects, and the game state is large and updated
                // often, so these development checks would complain or slow every update.
                // Reducers made with createSlice are kept immutable by Immer instead.
                immutableCheck: false,
                serializableCheck: false
            }).concat(callAPIMiddleware);

            return import.meta.env.PROD ? middleware.concat(sentryReporter) : middleware;
        },
        devTools: !import.meta.env.PROD
    });

    if (import.meta.hot) {
        import.meta.hot.accept('./redux/reducers', (mod) => {
            store.replaceReducer(mod.default);
        });
    }

    return store;
}
