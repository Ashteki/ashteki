import React from 'react';
import classNames from 'classnames';

import CardPilePopup from './CardPilePopup';
import CardImage from './CardImage';
import usePilePopup from './usePilePopup';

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
    const { showPopup, placeOverBoard, togglePopup, closePopup } = usePilePopup(cards);

    // Meditating asks the player to click their draw pile.
    const canSelectPile = source === 'deck' && !!player?.canSelectDeck;
    let classNameStr = classNames('card-pile-link', className, { selectable: canSelectPile });

    // The conjuration pile shows the conjuration back, even when it's empty.
    const card = { facedown: true, isConjuration: source === 'archives' };

    return (
        <div
            className={classNameStr}
            onClick={(event) => {
                // The popup is inside the link: a click in it (resizing it, say) isn't on the link.
                if (event.target.closest('.movable-panel')) {
                    return;
                }

                if (canSelectPile) {
                    onPileClick && onPileClick(source);
                } else if (!disablePopup) {
                    togglePopup();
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
                            closePopup();
                        }

                        onCardClick && onCardClick(card);
                    }}
                    onCloseClick={closePopup}
                    onDragDrop={onDragDrop}
                    onMouseOut={onMouseOut}
                    onMouseOver={onMouseOver}
                    placeOverBoard={placeOverBoard}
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
