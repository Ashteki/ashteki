import React from 'react';
import CardPile from './CardPile';
import SquishableCardPanel from './SquishableCardPanel';
import Droppable from './Droppable';
import DicePanel from './DicePanel';
import './PlayerRow.scss';
import classNames from 'classnames';

const PlayerRow = ({
    active,
    archives,
    cardSize,
    isMe,
    hand,
    leftMode,
    manualMode,
    onCardClick,
    onCardAltClick,
    onDragDrop,
    onMouseOut,
    onMouseOver,
    onMenuItemClick,
    side,
    dice,
    onDieClick,
    purgedPile,
    showArchives = true,
    showDice = true
}) => {
    const renderDroppablePile = (source, child) => {
        return isMe ? (
            <Droppable onDragDrop={onDragDrop} source={source} manualMode={manualMode}>
                {child}
            </Droppable>
        ) : (
            child
        );
    };

    const renderResources = (dice) =>
        showDice && (
            <DicePanel
                dice={dice}
                onDieClick={onDieClick}
                onMenuItemClick={onMenuItemClick}
                onMouseOut={onMouseOut}
                onMouseOver={onMouseOver}
                side={side}
                size={cardSize}
            />
        );

    let cardPileProps = {
        manualMode: manualMode,
        onCardClick: onCardClick,
        onCardAltClick: onCardAltClick,
        onDragDrop: onDragDrop,
        onMenuItemClick: onMenuItemClick,
        onMouseOut: onMouseOut,
        onMouseOver: onMouseOver,
        popupLocation: side,
        size: cardSize
    };

    let handToRender = (
        <SquishableCardPanel
            cards={hand}
            className='panel hand'
            groupVisibleCards
            manualMode={manualMode}
            maxCards={5}
            onCardClick={onCardClick}
            onCardAltClick={onCardAltClick}
            onMenuItemClick={onMenuItemClick}
            onMouseOut={onMouseOut}
            onMouseOver={onMouseOver}
            rotateHeader={true}
            source='hand'
            title='Hand'
            cardSize={cardSize}
            side={side}
        />
    );

    let archivesToRender = (
        <CardPile
            className='archives'
            title='Conjurations'
            source='archives'
            cards={archives}
            hiddenTopCard={true}
            {...cardPileProps}
        />
    );

    let purged = (
        <CardPile
            className='purged'
            title='RFG'
            source='purged'
            cards={purgedPile}
            {...cardPileProps}
        />
    );

    const cn = classNames('player-home-row-container pt-1 pb-1', {
        'active-player': active
    });

    return (
        <div className={cn}>
            {leftMode && renderResources(dice)}
            {leftMode && showArchives && renderDroppablePile('archives', archivesToRender)}
            {renderDroppablePile('hand', handToRender)}
            {!leftMode && showArchives && renderDroppablePile('archives', archivesToRender)}
            {!leftMode && renderResources(dice)}
            {(purgedPile.length > 0 || manualMode) && renderDroppablePile('purged', purged)}
        </div>
    );
};

PlayerRow.displayName = 'PlayerRow';

export default PlayerRow;
