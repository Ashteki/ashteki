import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { loadEvent } from '../../redux/actions';

/**
 * Loads a tournament for its pages
 * @returns {{ loaded?: { event: object, players: object[] }, failed: boolean, reload: Function }}
 */
export function useEvent(slug) {
    const dispatch = useDispatch();
    const hasToken = useSelector((state) => !!state.auth.token);
    const [state, setState] = useState({});

    const reload = useCallback(
        async (isCurrent = () => true) => {
            const response = await dispatch(loadEvent(slug, hasToken));
            if (isCurrent()) {
                setState({ slug, loaded: response, failed: !response });
            }
        },
        [dispatch, slug, hasToken]
    );

    useEffect(() => {
        let current = true;
        reload(() => current);

        return () => {
            current = false;
        };
    }, [reload]);

    // until the next one has loaded, the last one isn't this one
    return state.slug === slug
        ? { loaded: state.loaded, failed: state.failed, reload }
        : { failed: false, reload };
}
