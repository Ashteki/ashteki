import React from 'react';
import { Col, Form, Row } from 'react-bootstrap';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faStar as faStarSolid, faXmark } from '@fortawesome/free-solid-svg-icons';
import { faStar } from '@fortawesome/free-regular-svg-icons';
import CardImage from '../GameBoard/CardImage';
import { firstFiveSize } from './deckBuilder.mjs';
import './FirstFiveSelector.scss';

/**
 * The deck editor's first five mode: a slot for each card of the starting hand, with the cards
 * in the first five in them, and below them the deck's cards. Clicking a deck card puts it in
 * the first five or takes it out; clicking a slot takes its card out. The slots are a form row,
 * labelled like the deck editor's other fields; the deck's cards take the full width below.
 * @param {object} props
 * @param {object[]} props.cards the deck's card entries, hydrated, with ff for the first five
 * @param {function(object, boolean): void} props.onChange called with card data, and whether
 *     the card is to be in the first five
 */
function FirstFiveSelector({ cards, onChange }) {
    const chosen = cards.filter((c) => c.ff);
    const full = chosen.length >= firstFiveSize;
    const slots = Array.from(
        { length: Math.max(firstFiveSize, chosen.length) },
        (_, i) => chosen[i]
    );
    const deckCards = [...cards].sort((a, b) => a.card.name.localeCompare(b.card.name));

    let note = null;
    if (chosen.length > firstFiveSize) {
        note = (
            <div className='first-five-note warning'>
                {chosen.length} cards are marked: the game uses the first {firstFiveSize} in the
                list.
            </div>
        );
    } else if (cards.length === 0) {
        note = <div className='first-five-note'>Add cards to the deck to choose from.</div>;
    } else if (chosen.length < firstFiveSize) {
        note = (
            <div className='first-five-note'>
                {chosen.length === 0
                    ? 'Click cards below to choose your first five, or choose your hand when the game starts.'
                    : `The other ${
                          firstFiveSize - chosen.length
                      } you choose when the game starts, or are drawn at random.`}
            </div>
        );
    }

    return (
        <div className='first-five-selector'>
            <Form.Group as={Row} role='group' aria-labelledby='first-five-label'>
                <Form.Label column sm='3' as='div' id='first-five-label'>
                    First five ({chosen.length}/{firstFiveSize})
                </Form.Label>
                <Col>
                    <div className='first-five-slots'>
                        {slots.map((entry, index) =>
                            entry ? (
                                <button
                                    type='button'
                                    key={entry.id}
                                    className={`first-five-slot${
                                        index >= firstFiveSize ? ' extra' : ''
                                    }`}
                                    title={`Take ${entry.card.name} out of the first five`}
                                    aria-label={`Take ${entry.card.name} out of the first five`}
                                    onClick={() => onChange(entry.card, false)}
                                >
                                    <CardImage card={entry.card} noIndex={true} />
                                    <span className='first-five-remove'>
                                        <FontAwesomeIcon icon={faXmark} />
                                    </span>
                                </button>
                            ) : (
                                <div key={'empty-' + index} className='first-five-slot empty' />
                            )
                        )}
                    </div>
                    {note}
                </Col>
            </Form.Group>
            <div className='first-five-cards'>
                {deckCards.map((entry) => {
                    const inFirstFive = !!entry.ff;
                    const disabled = !inFirstFive && full;
                    const label = inFirstFive
                        ? `Take ${entry.card.name} out of the first five`
                        : disabled
                          ? `${entry.card.name}: the first five is full`
                          : `Put ${entry.card.name} in the first five`;

                    return (
                        <button
                            type='button'
                            key={entry.id}
                            className={`first-five-card${inFirstFive ? ' chosen' : ''}`}
                            title={label}
                            aria-label={label}
                            aria-pressed={inFirstFive}
                            disabled={disabled}
                            onClick={() => onChange(entry.card, !inFirstFive)}
                        >
                            <CardImage card={entry.card} noIndex={true} />
                            <span className='first-five-star'>
                                <FontAwesomeIcon icon={inFirstFive ? faStarSolid : faStar} />
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

FirstFiveSelector.displayName = 'FirstFiveSelector';

export default FirstFiveSelector;
