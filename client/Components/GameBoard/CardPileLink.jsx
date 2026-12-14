import React, { useCallback, useEffect, useState } from 'react';
import classNames from 'classnames';

import CardPilePopup from './CardPilePopup';
import CardImage from './CardImage';

import './CardPileLink.scss';

const CardPileLink = ({
    cards,
    className,
    closeOnClick,
    disableMouseOver,
    disablePopup,
    manualMode,
    numDeckCards,
    showAlphaSort,
    onCardClick,
    onDragDrop,
    onMouseOut,
    onMouseOver,
    onPileClick,
    onTouchMove,
    player,
    popupLocation,
    popupMenu,
    size,
    source,
    title
}) => {
    const [showPopup, setShowPopup] = useState(false);
    const [manualPopup, setManualPopup] = useState(false);
    const updatePopupVisibility = useCallback(
        (value) => {
            setShowPopup(value);
        },
        [source]
    );

    useEffect(() => {
        if (manualPopup) {
            return;
        }

        if (cards?.some((card) => card.selectable)) {
            updatePopupVisibility(true);
        } else {
            updatePopupVisibility(false);
        }
    }, [cards, manualPopup, updatePopupVisibility]);

    // Meditating asks the player to click their draw pile.
    const canSelectPile = source === 'deck' && !!player?.canSelectDeck;
    let classNameStr = classNames('card-pile-link', className, { selectable: canSelectPile });

    // The conjuration pile shows the conjuration back, even when it's empty.
    const card = { facedown: true, isConjuration: source === 'archives' };

    return (
        <div
            className={classNameStr}
            onClick={() => {
                if (canSelectPile) {
                    onPileClick && onPileClick(source);
                } else if (!disablePopup) {
                    updatePopupVisibility(!showPopup);
                    setManualPopup(!showPopup);
                }
            }}
        >
            <div className='icon'>
                <CardImage card={card} size='icon' />
            </div>
            <div className={'text ' + title.toLowerCase()}>
                <span className='full-title'>{title}</span>
                <span className='short-title' title={title}>
                    {title.slice(0, 4)}
                </span>
                :
            </div>
            <div className={'count ' + title.toLowerCase()}>
                {source === 'deck' ? numDeckCards : cards.length}
            </div>
            {!disablePopup && showPopup && (
                <CardPilePopup
                    cards={cards}
                    disableMouseOver={disableMouseOver}
                    manualMode={manualMode}
                    showAlphaSort={showAlphaSort}
                    onCardClick={(card) => {
                        if (closeOnClick) {
                            updatePopupVisibility(false);
                            setManualPopup(false);
                        }

                        onCardClick && onCardClick(card);
                    }}
                    onCloseClick={() => {
                        updatePopupVisibility(!showPopup);
                        setManualPopup(!showPopup);
                    }}
                    onDragDrop={onDragDrop}
                    onMouseOut={onMouseOut}
                    onMouseOver={onMouseOver}
                    placeOverBoard={!manualPopup}
                    onTouchMove={onTouchMove}
                    popupLocation={popupLocation}
                    popupMenu={popupMenu}
                    size={size}
                    source={source}
                    title={title}
                />
            )}
        </div>
    );
};

CardPileLink.displayName = 'CardPileLink';
CardPileLink.defaultProps = {
    popupLocation: 'bottom'
};

export default CardPileLink;
