import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faMinusCircle,
    faPlusCircle,
    faSortAlphaDown,
    faSortNumericDown,
    faTimes
} from '@fortawesome/free-solid-svg-icons';

import PopupDefaults from './PopupDefaults';

import './MovablePanel.scss';

const MIN_WIDTH = 200;
const MIN_HEIGHT = 150;
// The gap kept between the panel and the edges of the window.
const MARGIN = 10;

const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

// Follow a pointer from pointerdown until it is let go, calling onMove with how far it has moved.
// The pointer is captured, so the panel keeps following it when it leaves the element.
const followPointer = (event, onMove, onEnd) => {
    const target = event.currentTarget;
    const startX = event.clientX;
    const startY = event.clientY;
    event.preventDefault();
    target.setPointerCapture(event.pointerId);

    const move = (moveEvent) => onMove(moveEvent.clientX - startX, moveEvent.clientY - startY);
    const end = () => {
        target.removeEventListener('pointermove', move);
        target.removeEventListener('pointerup', end);
        target.removeEventListener('pointercancel', end);
        onEnd();
    };

    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', end);
    target.addEventListener('pointercancel', end);
};

// Where the panel goes when it opened by itself for a choice (first five, say), wherever it was
// dragged to before: over the play area and nearly as wide. It can reach down over the Phoenixborn
// row, but stops above the hand, so cards can be moved between the pile and the hand. Moving or
// resizing it ends this (and moving it puts it back to its usual width).
const overBoardLayout = () => {
    const board = document.querySelector('.board-inner');
    if (!board) {
        return null;
    }

    const rect = board.getBoundingClientRect();

    // The last row on the player's side holds the hand (it's empty for some spectators).
    const ourRows = document.querySelectorAll('.player-home-row.our-side');
    const handRow = ourRows[ourRows.length - 1];
    const bottom = handRow?.childElementCount ? handRow.getBoundingClientRect().top : rect.bottom;
    const top = rect.top + 5;

    return {
        left: rect.left + 5,
        top,
        width: rect.width - 10,
        overBoard: true,
        maxHeight: Math.max(bottom - top - 5, MIN_HEIGHT)
    };
};

// The saved position and size, kept on screen in case they came from a bigger window. Older
// versions saved a whole style object: only its numbers are used.
const savedLayout = (key) => {
    let saved;
    try {
        saved = JSON.parse(localStorage.getItem(key));
    } catch {
        return null;
    }

    if (typeof saved?.left !== 'number' || typeof saved?.top !== 'number') {
        return null;
    }

    const layout = {
        left: clamp(saved.left, 0, window.innerWidth - 150),
        top: clamp(saved.top, 0, window.innerHeight - 150)
    };
    if (typeof saved.width === 'number' && typeof saved.height === 'number') {
        layout.width = saved.width;
        layout.height = saved.height;
    }

    return layout;
};

/**
 * A panel over the board that is moved by dragging its heading and resized from its bottom right
 * corner. Its size is set only here, on the panel; the content below the heading fills what's left
 * and scrolls (MovablePanel.scss).
 *
 * Until it's been moved the panel opens where PopupDefaults puts it (its `top` or `bottom`), and
 * the first layout effect turns that into a `left` and `top`, so moving and limiting the height
 * work from the top left corner.
 */
const MovablePanel = ({
    children,
    name,
    alphaSort,
    onAlphaClick,
    showAlphaSort,
    onCloseClick,
    onPlusClick,
    onMinusClick,
    placeOverBoard,
    side,
    title
}) => {
    const key = `${name}-${side}`;
    const popupRef = useRef(null);

    // { left, top, width, height, maxHeight, overBoard }, all optional.
    const [layout, setLayout] = useState(
        () => (placeOverBoard && overBoardLayout()) || savedLayout(key) || {}
    );
    const layoutRef = useRef(layout);
    layoutRef.current = layout;

    useLayoutEffect(() => {
        if (layout.left === undefined) {
            // A panel near the right edge is squeezed to the room left there: its content's width
            // says how much room it wants.
            const panel = popupRef.current;
            const rect = panel.getBoundingClientRect();
            const width = Math.min(Math.max(rect.width, panel.scrollWidth), 800);
            setLayout({
                left: Math.max(Math.min(rect.left, window.innerWidth - width - MARGIN), 0),
                top: Math.max(rect.top, MARGIN)
            });
        }
    }, [layout.left]);

    // The board can still be settling when the panel opens over it (an automatic card size is
    // worked out from the space the board has), so follow it until the panel is moved or resized.
    useEffect(() => {
        if (!layout.overBoard) {
            return;
        }

        const follow = () => {
            const next = overBoardLayout();
            if (next) {
                setLayout((last) => (last.overBoard ? next : last));
            }
        };
        const observer = new ResizeObserver(follow);
        for (const element of document.querySelectorAll('.board-inner, .player-home-row')) {
            observer.observe(element);
        }

        window.addEventListener('resize', follow);
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', follow);
        };
    }, [layout.overBoard]);

    const save = () => {
        const { left, top, width, height } = layoutRef.current;
        localStorage.setItem(key, JSON.stringify({ left, top, width, height }));
    };

    const onHeadingPointerDown = (event) => {
        // The heading's buttons are clicked, not dragged.
        if (event.button !== 0 || event.target.closest('a, button')) {
            return;
        }

        const start = popupRef.current.getBoundingClientRect();
        followPointer(
            event,
            (dx, dy) =>
                setLayout((last) => {
                    // A panel placed over the board goes back to its usual width and height limit
                    // when moved.
                    const width = last.overBoard ? undefined : last.width;
                    const panelWidth = width ?? Math.min(start.width, 800);

                    return {
                        width,
                        height: last.height,
                        left: clamp(start.left + dx, MARGIN, window.innerWidth - panelWidth),
                        top: clamp(start.top + dy, MARGIN, window.innerHeight - 50)
                    };
                }),
            save
        );
    };

    const onGripPointerDown = (event) => {
        if (event.button !== 0) {
            return;
        }

        event.stopPropagation();
        const start = popupRef.current.getBoundingClientRect();
        followPointer(
            event,
            (dx, dy) =>
                setLayout((last) => ({
                    left: last.left,
                    top: last.top,
                    width: clamp(
                        start.width + dx,
                        MIN_WIDTH,
                        window.innerWidth - start.left - MARGIN
                    ),
                    height: clamp(
                        start.height + dy,
                        MIN_HEIGHT,
                        window.innerHeight - start.top - MARGIN
                    )
                })),
            save
        );
    };

    let style;
    if (layout.left === undefined) {
        const defaults = PopupDefaults[key] || {};
        style = defaults.top || defaults.bottom ? { ...defaults } : { ...defaults, top: MARGIN };
    } else {
        style = {
            left: layout.left,
            top: layout.top,
            maxHeight:
                layout.maxHeight ?? Math.max(window.innerHeight - layout.top - MARGIN, MIN_HEIGHT)
        };
    }

    if (layout.width !== undefined) {
        style.width = layout.width;
        style.maxWidth = 'none';
    }

    if (layout.height !== undefined) {
        style.height = layout.height;
    }

    return (
        <div ref={popupRef} className='panel panel-primary movable-panel' style={style}>
            <div
                className='panel-heading'
                onClick={(event) => event.stopPropagation()}
                onPointerDown={onHeadingPointerDown}
            >
                {onMinusClick && (
                    <span className='zoom-buttons'>
                        <a className='zoom-minus' onClick={onMinusClick}>
                            <FontAwesomeIcon icon={faMinusCircle} />
                        </a>
                        /
                        <a className='zoom-plus' onClick={onPlusClick}>
                            <FontAwesomeIcon icon={faPlusCircle} />
                        </a>
                    </span>
                )}
                {showAlphaSort && (
                    <span className='alpha-buttons'>
                        <a className='alpha-button' onClick={onAlphaClick}>
                            <FontAwesomeIcon
                                icon={alphaSort ? faSortNumericDown : faSortAlphaDown}
                            />
                        </a>
                    </span>
                )}
                <span className='text-center'>{title}</span>
                <span className='float-end'>
                    <a className='close-button' onClick={onCloseClick}>
                        <FontAwesomeIcon icon={faTimes} />
                    </a>
                </span>
            </div>
            <div className='movable-panel-content'>{children}</div>
            <div
                className='movable-panel-grip'
                onClick={(event) => event.stopPropagation()}
                onPointerDown={onGripPointerDown}
            />
        </div>
    );
};

MovablePanel.displayName = 'MovablePanel';

export default MovablePanel;
