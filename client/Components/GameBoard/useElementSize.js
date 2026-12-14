import { useLayoutEffect, useState } from 'react';

/**
 * The size of an element, kept up to date with a ResizeObserver, or null until it's measured or
 * while measuring is off. Measured first in a layout effect, so the first paint can already use it.
 * @param {Element | null} element
 * @param {boolean} enabled
 * @returns {{ width: number, height: number } | null}
 */
const useElementSize = (element, enabled) => {
    const [size, setSize] = useState(null);

    useLayoutEffect(() => {
        if (!enabled || !element) {
            setSize(null);
            return;
        }

        const measure = () => {
            const width = Math.round(element.clientWidth);
            const height = Math.round(element.clientHeight);
            setSize((last) =>
                last && last.width === width && last.height === height ? last : { width, height }
            );
        };

        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, [element, enabled]);

    return size;
};

export default useElementSize;
