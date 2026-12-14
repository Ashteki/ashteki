import React from 'react';
import classNames from 'classnames';

import DiceBox from './DiceBox';
import './DiceBox.scss';

/**
 * A player's dice, labelled down the left side like the spellboard. Boxed (the default) it's a
 * card tall with up to 5 dice a row; as a strip it's one row of dice, for a row of its own.
 */
const DicePanel = ({
    dice,
    onDieClick,
    onMenuItemClick,
    onMouseOut,
    onMouseOver,
    side,
    size,
    strip
}) => {
    const className = classNames('panel dice-panel', {
        'card-pile resources': !strip,
        [size]: !strip && size !== 'normal',
        strip
    });

    return (
        <div className={className}>
            <h3 className='panel-header-rotated'>
                {side === 'top' && <span className='visually-hidden'>Opponent&apos;s</span>}
                Dice
            </h3>
            <DiceBox
                dice={dice}
                size={size}
                onDieClick={onDieClick}
                onMenuItemClick={onMenuItemClick}
                onMouseOver={onMouseOver}
                onMouseOut={onMouseOut}
            />
        </div>
    );
};

export default DicePanel;
