import { useCallback, useRef, useState } from 'react';
import { useStore } from 'react-redux';
import { toast } from 'react-toastify';

/**
 * Makes changes to events, one at a time, showing why one was refused
 * @returns {[boolean, (action: object) => Promise<object>]} whether one is being made, and the
 * function that makes one, which resolves to the response, or undefined if it was refused
 */
export function useEventChange() {
    const store = useStore();
    const [busy, setBusy] = useState(false);
    const running = useRef(false);

    const change = useCallback(
        async (action) => {
            if (running.current) {
                return;
            }

            running.current = true;
            setBusy(true);
            const response = await store.dispatch(action);
            running.current = false;
            setBusy(false);
            if (!response) {
                toast.error(
                    store.getState().api.CHANGE_EVENT?.message || 'That could not be changed.'
                );
            }

            return response;
        },
        [store]
    );

    return [busy, change];
}
