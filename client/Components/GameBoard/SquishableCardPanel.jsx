import React, { useCallback, useState } from 'react';
import classNames from 'classnames';

import Card from './Card';
import useElementSize from './useElementSize';

import './SquishableCardPanel.scss';

function SquishableCardPanel({
    cards,
    maxCards,
    title,
    side,
    rotateHeader,
    className,
    cardSize,
    manualMode,
    onCardClick,
    onCardAltClick,
    onDieClick,
    onMouseOver,
    onMouseOut,
    onMenuItemClick,
    focusDupes,
    groupVisibleCards,
    reverse,
    source
}) {
    // With maxCards set, the panel is wide enough for that many cards, but can shrink when its row
    // is short of room; it then squeezes its cards into the width it has.
    const [panel, setPanel] = useState(null);
    const measured = useElementSize(panel, !!maxCards);

    const getCardDimensions = useCallback(() => {
        let multiplier = getCardSizeMultiplier(cardSize);
        return {
            width: 65 * multiplier,
            height: 91 * multiplier
        };
    }, [cardSize]);

    const getCardSizeMultiplier = (size) => {
        switch (size) {
            case 'small':
                return 0.6;
            case 'large':
                return 1.4;
            case 'x-large':
                return 2;
        }
        return 1;
    };

    const getOverallDimensions = useCallback(() => {
        let cardDimensions = getCardDimensions();
        return {
            width: (cardDimensions.width + 5) * maxCards,
            height: cardDimensions.height
        };
    }, [maxCards, getCardDimensions]);

    const hasMixOfVisibleCards = useCallback(() => {
        return cards.some((card) => !!card.code) && cards.some((card) => !card.code);
    }, [cards]);

    const getCards = useCallback(
        (needsSquish, availableWidth) => {
            let dimensions = getCardDimensions();

            let cardList = [...cards];
            let cardIndex = 0;
            let handLength = cardList ? cardList.length : 0;
            let cardWidth = dimensions.width;

            let requiredWidth = handLength * cardWidth;
            let overflow = requiredWidth - availableWidth;
            let offset = overflow / (handLength - 1);

            cardList = cardList.sort((a, b) => (a.cardSlot < b.cardSlot ? -1 : 1));
            if (groupVisibleCards && hasMixOfVisibleCards()) {
                cardList = cardList.sort((a, b) => (a.facedown && !b.facedown ? -1 : 1));
            }

            // With focusDupes, more copies of a card in the same slot overlap the copy before,
            // showing a strip of it (cardSizes.mjs spellboardWidth counts on this). A negative
            // margin, so the panel is only as wide as it looks.
            let dupeOverlap = (47 * cardWidth) / 65;
            let lastCardSlot = '';
            let hand = cardList.map((card, i) => {
                let dupe = focusDupes && lastCardSlot === card.cardSlot;
                lastCardSlot = card.cardSlot;

                let style = {};
                if (needsSquish) {
                    style.left = (cardWidth - offset) * cardIndex++ + 'px';
                }
                if (dupe) {
                    style.marginLeft = -dupeOverlap + 'px';
                }

                if (reverse) {
                    style.zIndex = -i;
                }
                return (
                    <Card
                        key={card.uuid}
                        card={card}
                        disableMouseOver={!card.name}
                        canDrag={manualMode}
                        onClick={onCardClick}
                        onAltClick={onCardAltClick}
                        onDieClick={onDieClick}
                        onMouseOver={onMouseOver}
                        onMouseOut={onMouseOut}
                        onMenuItemClick={onMenuItemClick}
                        side={side}
                        size={cardSize}
                        style={style}
                        source={source}
                    />
                );
            });

            return hand;
        },
        [
            cards,
            cardSize,
            manualMode,
            onCardClick,
            onCardAltClick,
            onDieClick,
            onMouseOver,
            onMouseOut,
            onMenuItemClick,
            side,
            focusDupes,
            groupVisibleCards,
            reverse,
            source,
            hasMixOfVisibleCards,
            getCardDimensions
        ]
    );

    let dimensions = getOverallDimensions();
    let cardWidth = getCardDimensions().width;
    let cardCount = cards ? cards.length : 0;
    // The width the cards have: what the panel measures inside its border once it has been
    // measured, or else the width it asks for.
    let availableWidth = measured ? measured.width : dimensions.width;
    let needsSquish =
        cardCount > maxCards ||
        (cardCount > 1 && cardCount * (cardWidth + 5) - 5 > availableWidth + 0.5);
    let renderedCards = getCards(needsSquish, availableWidth);

    let panelClassName = classNames('squishable-card-panel', className, {
        [cardSize]: cardSize !== 'normal',
        squish: needsSquish,
        rotated: rotateHeader
    });

    let style = { height: dimensions.height + 'px' };
    if (maxCards) {
        // Box sizing includes the rotated header's border. When squeezed, each card still shows at
        // least half its width.
        let border = rotateHeader ? 18 : 0;
        style.width = dimensions.width + border + 'px';
        style.minWidth = border + cardWidth + ((maxCards - 1) * cardWidth) / 2 + 'px';
        style.flexShrink = 1;
    }

    let panelHeaderStyle = rotateHeader ? 'panel-header-rotated' : 'panel-header';
    let opponentSrText =
        side === 'top' ? <span className='visually-hidden'>Opponent&apos;s</span> : null;

    return (
        <div className={panelClassName} style={style} ref={setPanel}>
            {title && (
                <h3 className={panelHeaderStyle}>
                    {opponentSrText}
                    {title}&nbsp;
                    <span aria-hidden={true}>(</span>
                    {renderedCards.length}
                    <span aria-hidden={true}>)</span>
                </h3>
            )}
            {renderedCards}
        </div>
    );
}

SquishableCardPanel.displayName = 'SquishableCardPanel';

export default SquishableCardPanel;
