import React from 'react';
import { Link } from 'react-router-dom';
import classNames from 'classnames';
import dayjs from 'dayjs';

import DeckDice from './DeckDice';

const countText = (count, singular) => `${count} ${singular}${count === 1 ? '' : 's'}`;

// A published deck in a list. sort is the one the list was loaded with, which says what its players
// count. It links to the deck's page, or with onDeckSelected a click on it calls that.
const PublishedDeckRow = ({ deck, sort, onDeckSelected }) => {
    const title = deck.name || 'Unnamed deck';
    const canSelect = onDeckSelected && deck.status.legalToPlay;
    const details = [
        `${deck.username ? `By ${deck.username}, ` : ''}${dayjs(deck.published).format('D MMM YYYY')}`
    ];
    if (deck.players !== undefined) {
        details.push(
            `Used by ${countText(deck.players, 'player')}` +
                (sort === 'popular' ? ' in the last 60 days' : '')
        );
    }
    details.push(countText(deck.likes, 'like'));
    if (deck.basedOn) {
        details.push(`Based on a deck by ${deck.basedOn}`);
    }
    if (deck.withdrawn) {
        details.push('Withdrawn by its owner');
    } else if (deck.listedShareId) {
        details.push('There is a newer version');
    }

    return (
        <div
            className={classNames('decklist-card card', {
                invalid: onDeckSelected && !canSelect
            })}
        >
            <div
                className='decklist-accordion-header card-header'
                onClick={canSelect ? () => onDeckSelected(deck) : undefined}
            >
                <div
                    className={`decklist-entry-image ${deck.phoenixborn[0].id}`}
                    title={deck.phoenixborn[0].card.name}
                />
                <div>
                    {onDeckSelected ? (
                        <button className='decklist-title' disabled={!canSelect}>
                            {title}
                        </button>
                    ) : (
                        <Link to={`/decks/shared?id=${encodeURIComponent(deck.shareId)}`}>
                            {title}
                        </Link>
                    )}{' '}
                    <span>{deck.phoenixborn[0].card.name}</span>
                    <DeckDice deck={deck} />
                    <div className='win-rate'>{details.join('. ')}.</div>
                </div>
            </div>
        </div>
    );
};

PublishedDeckRow.displayName = 'PublishedDeckRow';

export default PublishedDeckRow;
