import React, { useMemo, useState } from 'react';
import { Modal, ToggleButton } from 'react-bootstrap';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faMagnifyingGlassPlus, faMinus } from '@fortawesome/free-solid-svg-icons';
import { faSquareCheck } from '@fortawesome/free-regular-svg-icons';
import CardImage from '../GameBoard/CardImage';
import CardFilters, { activeFilter } from '../Cards/CardFilters.jsx';
import { filterCards } from '../../cardFilter.mjs';
import { isDeckCard, leaderTypes, maxCopies } from './deckBuilder.mjs';
import './DeckCardBrowser.scss';

/**
 * The deck editor's browse mode: the cards a deck can use, as on the cards page. Clicking a card
 * adds a copy to the deck, or for a Phoenixborn or Chimera makes it the deck's.
 * @param {object} props
 * @param {object[]} props.cardPool the cards this deck can use
 * @param {object} props.filter the filter, kept by the editor so it lasts between modes; as
 *     well as the cards page's filter, inDeck shows only the cards in the deck
 * @param {function(object): void} props.onFilterChange
 * @param {Object<string, number>} props.counts copies of each card in the deck, by stub
 * @param {string} props.leaderId the deck's Phoenixborn or Chimera
 * @param {function(object): void} props.onAdd
 * @param {function(object): void} props.onRemove
 * @param {function(object): void} props.onChooseLeader
 */
function DeckCardBrowser({
    cardPool,
    filter,
    onFilterChange,
    counts,
    leaderId,
    onAdd,
    onRemove,
    onChooseLeader
}) {
    const [zoomedCard, setZoomedCard] = useState(null);

    const cards = useMemo(() => {
        // a Phoenixborn or Chimera is in the deck if it's the deck's
        const inDeck = (card) =>
            leaderTypes.includes(card.type) ? card.stub === leaderId : !!counts[card.stub];

        return filterCards(cardPool, { ...activeFilter(filter), includeRestricted: true }).filter(
            (card) =>
                (isDeckCard(card) || leaderTypes.includes(card.type)) &&
                (!filter.inDeck || inDeck(card))
        );
    }, [cardPool, filter, counts, leaderId]);

    return (
        <div className='deck-card-browser'>
            <CardFilters
                filter={filter}
                onChange={onFilterChange}
                // conjurations come with the cards that conjure them
                leaveOutTypes={['Conjuration']}
                afterTypes={
                    <ToggleButton
                        id='in-deck'
                        type='checkbox'
                        value='in-deck'
                        checked={!!filter.inDeck}
                        onChange={(e) =>
                            onFilterChange({ ...filter, inDeck: e.currentTarget.checked })
                        }
                        className='mini def icon-filter'
                        title='Only cards in the deck'
                    >
                        <FontAwesomeIcon icon={faSquareCheck} />
                        <span className='visually-hidden'>Only cards in the deck</span>
                    </ToggleButton>
                }
            />
            <div className='deck-card-browser-cards'>
                {cards.length === 0 && <div className='no-cards'>No cards match.</div>}
                {cards.map((card) => {
                    const isLeader = leaderTypes.includes(card.type);
                    const count = counts[card.stub] || 0;
                    const chosen = isLeader && card.stub === leaderId;
                    const full = !isLeader && count >= maxCopies;
                    const label = isLeader
                        ? `Use ${card.name}`
                        : full
                        ? `${card.name}: ${maxCopies} copies in the deck`
                        : `Add a copy of ${card.name}`;

                    return (
                        <div
                            key={card.stub}
                            className={`browser-card${full ? ' full' : ''}${
                                chosen ? ' chosen' : ''
                            }`}
                        >
                            <button
                                type='button'
                                className='browser-card-image'
                                title={label}
                                aria-label={label}
                                disabled={full || chosen}
                                onClick={() => (isLeader ? onChooseLeader(card) : onAdd(card))}
                            >
                                <CardImage card={card} noIndex={true} />
                            </button>
                            <button
                                type='button'
                                className='browser-card-zoom'
                                title={`Show ${card.name}`}
                                aria-label={`Show ${card.name}`}
                                onClick={() => setZoomedCard(card)}
                            >
                                <FontAwesomeIcon icon={faMagnifyingGlassPlus} />
                            </button>
                            {chosen && (
                                <div className='browser-card-count'>
                                    <FontAwesomeIcon icon={faCheck} />
                                </div>
                            )}
                            {count > 0 && (
                                <div className='browser-card-count'>
                                    <button
                                        type='button'
                                        title={`Remove a copy of ${card.name}`}
                                        aria-label={`Remove a copy of ${card.name}`}
                                        onClick={() => onRemove(card)}
                                    >
                                        <FontAwesomeIcon icon={faMinus} />
                                    </button>
                                    <span>{count}</span>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
            <Modal show={!!zoomedCard} onHide={() => setZoomedCard(null)} centered>
                <Modal.Body className='card-zoom-modal' onClick={() => setZoomedCard(null)}>
                    {zoomedCard && <CardImage card={zoomedCard} noIndex={true} />}
                </Modal.Body>
            </Modal>
        </div>
    );
}

DeckCardBrowser.displayName = 'DeckCardBrowser';

export default DeckCardBrowser;
