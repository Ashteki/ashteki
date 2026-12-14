import React from 'react';
import classNames from 'classnames';

import Card from './Card';
import './PlayerBoard.scss';
import { AnimatePresence, motion } from 'motion/react';
import { upgradeOffset, upgradeStack } from '../../cardSizes.mjs';

const PlayerBoard = ({
    active,
    attack,
    cardsInPlay,
    cardSize,
    manualMode,
    onCardClick,
    onDieClick,
    onMenuItemClick,
    onMouseOut,
    onMouseOver,
    rowDirection,
    side
}) => {
    const attackInvolvesCard = (card) => {
        if (!attack) return false;

        return attack.battles.some(
            (b) =>
                b.attacker === card.uuid ||
                (b.target === card.uuid && !b.guard) ||
                b.guard === card.uuid
        );
    };

    let className = classNames('player-board', {
        'our-side': rowDirection === 'default',
        'active-player': active
    });

    // Alterations show above their unit, so leave room for the tallest stack.
    let style = { marginTop: upgradeStack(cardsInPlay) * upgradeOffset(cardSize) + 'px' };

    return (
        <div className={className} style={style}>
            <div className='card-row'>
                <AnimatePresence>
                    {cardsInPlay &&
                        cardsInPlay
                            .filter((c) => !attackInvolvesCard(c))
                            .map((card) => (
                                <motion.div
                                    key={card.uuid}
                                    initial={{ opacity: 0.6, scale: 0.9 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    exit={{ opacity: 0.6, scale: 0.9 }}
                                >
                                    <Card
                                        key={card.uuid}
                                        canDrag={manualMode}
                                        card={card}
                                        disableMouseOver={card.facedown && !card.code}
                                        onDieClick={onDieClick}
                                        onClick={onCardClick}
                                        onMenuItemClick={onMenuItemClick}
                                        onMouseOut={onMouseOut}
                                        onMouseOver={onMouseOver}
                                        size={cardSize}
                                        source='play area'
                                        side={side}
                                    />
                                </motion.div>
                            ))}
                </AnimatePresence>
            </div>
        </div>
    );
};

export default PlayerBoard;
