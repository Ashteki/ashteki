import React from 'react';
import { Modal } from 'react-bootstrap';
import { useSelector } from 'react-redux';

import DeckHeader from '../Decks/DeckHeader';
import DeckSummary from '../Decks/DeckSummary';
import { hydrateDeck } from '../Decks/deckBuilder.mjs';

/**
 * Shows decks kept in the record of a game or a tournament
 * @param {{ player: string, phoenixborn: object[] }[]} decks - undefined while they load
 */
const DecksModal = ({ title, decks, onClose }) => {
    const cards = useSelector((state) => state.cards.cards);
    const isLoaded = decks && Object.keys(cards || {}).length > 0;

    return (
        <Modal show onHide={onClose} size='xl' className='event-decks'>
            <Modal.Header closeButton>
                <Modal.Title>{title}</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {!isLoaded && <div>Loading...</div>}
                {isLoaded &&
                    decks.map((stored) => {
                        const deck = hydrateDeck(stored, cards);
                        return (
                            <section key={stored.player}>
                                {decks.length > 1 && <h3>{stored.player}</h3>}
                                <DeckHeader deck={deck} />
                                <DeckSummary deck={deck} editMode />
                            </section>
                        );
                    })}
            </Modal.Body>
        </Modal>
    );
};

export default DecksModal;
