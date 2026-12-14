import React, { useEffect, useRef, useState } from 'react';
import { useDrag } from 'react-dnd';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faMinusCircle,
    faPlusCircle,
    faSortAlphaAsc,
    faSortAlphaDown,
    faSortNumericDown,
    faTimes
} from '@fortawesome/free-solid-svg-icons';

import { ItemTypes } from '../../constants';
import PopupDefaults from './PopupDefaults';

import './MovablePanel.scss';
import { Resizable } from 're-resizable';

// Room for the panel heading, so the body's height can be limited to what fits on screen.
const HEADING_HEIGHT = 45;
const MIN_BODY_HEIGHT = 150;

const px = (value) => (value === undefined ? undefined : parseFloat(value));

// Limit the panel body to the space between the panel's top and the bottom of the window (or
// its bottom edge, when it has one), so a long list scrolls inside the panel.
const withMaxHeight = (style) => {
    const top = px(style.top) ?? 10;
    const bottom = px(style.bottom) ?? 10;
    const bodyHeight = Math.max(
        window.innerHeight - top - bottom - HEADING_HEIGHT,
        MIN_BODY_HEIGHT
    );

    return { ...style, '--panel-body-max-height': `${bodyHeight}px` };
};

// Where the panel goes when it opened by itself for a choice (first five, say), wherever it was
// dragged to before: over the play area, as wide as the player's own Phoenixborn row (discard to
// spellboard) or the play area when that isn't there. It can reach down over that row, but stops
// above the hand, so cards can be moved between the pile and the hand. Dragging it puts it back
// to its usual width.
const overBoardStyle = () => {
    const board = document.querySelector('.board-inner');
    if (!board) {
        return null;
    }

    const rect = board.getBoundingClientRect();
    let left = rect.left + 5;
    let width = rect.width - 10;

    const spellboard = document.querySelector('.our-side .player-home-row-container .spellboard');
    const firstPile = spellboard?.closest('.player-home-row-container').firstElementChild;
    if (firstPile) {
        const rowLeft = firstPile.getBoundingClientRect().left;
        const rowWidth = spellboard.getBoundingClientRect().right - rowLeft;
        if (rowWidth > 300) {
            left = rowLeft;
            width = Math.min(rowWidth, rect.right - rowLeft);
        }
    }

    // The last row on the player's side holds the hand (it's empty for some spectators).
    const ourRows = document.querySelectorAll('.player-home-row.our-side');
    const handRow = ourRows[ourRows.length - 1];
    const bottom = handRow?.childElementCount ? handRow.getBoundingClientRect().top : rect.bottom;
    const top = rect.top + 5;

    return {
        position: 'fixed',
        left,
        top,
        width,
        maxWidth: 'none',
        '--panel-body-max-height': `${Math.max(
            bottom - top - 5 - HEADING_HEIGHT,
            MIN_BODY_HEIGHT
        )}px`
    };
};

// A saved position can come from a bigger window: keep at least part of the panel on screen.
const onScreen = (style) => {
    const result = { ...style };
    if (typeof result.left === 'number') {
        result.left = Math.max(0, Math.min(result.left, window.innerWidth - 150));
    }

    if (typeof result.top === 'number') {
        result.top = Math.max(0, Math.min(result.top, window.innerHeight - 150));
    }

    return result;
};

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

    const [position, setPosition] = useState(() => {
        const boardStyle = placeOverBoard && overBoardStyle();
        if (boardStyle) {
            return boardStyle;
        }

        const savedStyle = localStorage.getItem(key);
        const style = (savedStyle && JSON.parse(savedStyle)) || PopupDefaults[key];

        return withMaxHeight(onScreen(Object.assign({ top: 10 }, style)));
    });
    const popupRef = useRef(null);

    // this function limits the x/y so that the popup is not lost off the edges
    const getStyle = (offset) => {
        const style = {
            left: Math.max(offset.x, 10),
            top: Math.max(offset.y, 10),
            position: 'fixed'
        };

        const popupWidth = popupRef.current?.getBoundingClientRect().width;

        // lost off the window to the right
        if (popupWidth && style.left + popupWidth > window.innerWidth) {
            style.left = window.innerWidth - popupWidth;
        }

        // lost off the window to the bottom
        if (style.top + 50 > window.innerHeight) {
            style.top = window.innerHeight - 50;
        }

        return withMaxHeight(style);
    };

    const [{ isDragging, dragOffset }, drag] = useDrag({
        type: ItemTypes.PANEL,
        item: { name: key },
        collect: (monitor) => {
            return {
                isDragging: monitor.isDragging(),
                dragOffset: monitor.getSourceClientOffset()
            };
        },
        end: (_, monitor) => {
            const offset = monitor.getSourceClientOffset();
            if (!offset) {
                return;
            }
            const style = getStyle(offset);

            localStorage.setItem(`${key}`, JSON.stringify(style));
        }
    });

    useEffect(() => {
        if (isDragging && dragOffset) {
            let style = getStyle(dragOffset);

            setPosition(style);
        }
    }, [dragOffset, isDragging]);

    let content = (
        <div ref={popupRef} className='panel panel-primary movable-panel' style={position}>
            <Resizable
                enable={{
                    top: false,
                    right: false,
                    bottom: false,
                    left: false,
                    topRight: false,
                    bottomRight: true,
                    bottomLeft: false,
                    topLeft: false
                }}
                maxWidth={position.width ? undefined : 800}
                minWidth={200}
                minHeight={150}
            >
                <div
                    ref={drag}
                    className='panel-heading'
                    onClick={(event) => event.stopPropagation()}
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
                {children}
            </Resizable>
        </div>
    );

    return content;
};

MovablePanel.displayName = 'MovablePanel';

export default MovablePanel;
