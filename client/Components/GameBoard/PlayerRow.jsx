import React from 'react';
import CardPile from './CardPile';
import SquishableCardPanel from './SquishableCardPanel';
import Droppable from './Droppable';
import DiceBox from './DiceBox';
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
    showArchives = true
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

    let opponentSrText =
        side === 'top' ? <span className='visually-hidden'>Opponent&apos;s</span> : null;

    let classNameStr = classNames('panel', 'resources', 'card-pile', {
        [cardSize]: cardSize !== 'normal'
    });

    const renderResources = (dice) => {
        return (
            <div className={classNameStr}>
                <h3 className='panel-header'>
                    {opponentSrText}
                    Dice
                </h3>
                <DiceBox
                    dice={dice}
                    size={cardSize}
                    onDieClick={onDieClick}
                    onMenuItemClick={onMenuItemClick}
                    onMouseOver={onMouseOver}
                    onMouseOut={onMouseOut}
                />
            </div>
        );
    };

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
