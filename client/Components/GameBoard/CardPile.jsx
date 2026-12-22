import React from 'react';
import classNames from 'classnames';

import Card from './Card';
import CardPilePopup from './CardPilePopup';

import usePilePopup from './usePilePopup';

import './CardPile.scss';
import { useState } from 'react';
import { sizeDown, sizeUp } from '../../util';

const CardPile = ({
    cards,
    cardCount,
    className,
    closeOnClick,
    disableMouseOver,
    disablePopup,
    hiddenTopCard,
    manualMode,
    showAlphaSort,
    onCardClick,
    onCardAltClick,
    onDragDrop,
    onMenuItemClick,
    onMouseOut,
    onMouseOver,
    onPileClick,
    onTouchMove,
    player,
    popupLocation = 'bottom',
    popupMenu,
    showChains,
    size,
    source,
    title
}) => {
    const { showPopup, placeOverBoard, togglePopup, closePopup } = usePilePopup(cards);
    const [popupSize, setPopupSize] = useState(size);

    const onPlusClick = () => {
        setPopupSize(sizeUp(popupSize));
    };

    const onMinusClick = () => {
        setPopupSize(sizeDown(popupSize));
    };

    let classNameStr = classNames('panel', 'card-pile', className, {
        [size]: size !== 'normal'
    });

    let count = cardCount || (cards ? cards.length : 0);
    let cardCountStr = cardCount || (cards ? cards.length : '0');
    let headerText = title ? `${title} (${cardCountStr})` : '';
    let topCard = cards ? cards[0] : null;

    if (hiddenTopCard && count > 0) {
        topCard = { facedown: true, isConjuration: topCard && topCard.isConjuration };
    }

    const onPileClicked = () => {
        onPileClick && onPileClick(source);
    };

    return (
        <div className={classNameStr}>
            <div className='panel-header'>{headerText}</div>
            {topCard ? (
                <Card
                    canDrag={manualMode}
                    card={topCard}
                    source={source}
                    onMouseOver={onMouseOver}
                    onMouseOut={onMouseOut}
                    disableMouseOver={hiddenTopCard}
                    onClick={() => {
                        if (player && player.canSelectDeck) {
                            onPileClicked();
                        } else {
                            togglePopup();
                        }
                    }}
                    onMenuItemClick={onMenuItemClick}
                    size={size}
                />
            ) : (
                <div className='card-placeholder' />
            )}
            {!disablePopup && showPopup && (
                <CardPilePopup
                    cards={cards}
                    disableMouseOver={disableMouseOver}
                    manualMode={manualMode}
                    showAlphaSort={showAlphaSort}
                    onCardClick={(card) => {
                        // auto close
                        if (closeOnClick) {
                            closePopup();
                        }

                        // call handler
                        onCardClick && onCardClick(card);
                    }}
                    onCardAltClick={onCardAltClick}
                    onCloseClick={closePopup}
                    onDragDrop={onDragDrop}
                    onMenuItemClick={onMenuItemClick}
                    onMouseOut={onMouseOut}
                    onMouseOver={onMouseOver}
                    placeOverBoard={placeOverBoard}
                    onTouchMove={onTouchMove}
                    onPlusClick={onPlusClick}
                    onMinusClick={onMinusClick}
                    popupLocation={popupLocation}
                    popupMenu={popupMenu}
                    showChains={showChains}
                    size={popupSize}
                    source={source}
                    title={title}
                />
            )}
        </div>
    );
};

CardPile.displayName = 'CardPile';
CardPile.defaultProps = {
    popupLocation: 'bottom'
};

export default CardPile;
