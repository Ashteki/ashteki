import React from 'react';
import classNames from 'classnames';

import DeckDice from './DeckDice';

// A published deck in the deck picker, where a click on it calls onDeckSelected. details is the line
// of text about it.
const PublishedDeckRow = ({ deck, details, onDeckSelected }) => {
    const title = deck.name || 'Unnamed deck';
    const canSelect = deck.status.legalToPlay;

    return (
        <div className={classNames('decklist-card card', { invalid: !canSelect })}>
            <div
                className='decklist-accordion-header card-header'
                onClick={canSelect ? () => onDeckSelected(deck) : undefined}
            >
                <div
                    className={`decklist-entry-image ${deck.phoenixborn[0].id}`}
                    title={deck.phoenixborn[0].card.name}
                />
                <div>
                    <button className='decklist-title' disabled={!canSelect}>
                        {title}
                    </button>{' '}
                    <span>{deck.phoenixborn[0].card.name}</span>
                    <DeckDice deck={deck} />
                    <div className='win-rate'>{details}</div>
                </div>
            </div>
        </div>
    );
};

PublishedDeckRow.displayName = 'PublishedDeckRow';

export default PublishedDeckRow;
