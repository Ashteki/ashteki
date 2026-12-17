import React from 'react';
import { Col, Form, Row } from 'react-bootstrap';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMinus, faPlus } from '@fortawesome/free-solid-svg-icons';
import { playerDiceCount, playerMagics } from './deckBuilder.mjs';
import '../GameBoard/Die.scss';
import './DiceSelector.scss';

const capitalise = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Chooses a player deck's dice: a die of each magic, with buttons to add and take away dice.
 * A form row, labelled like the deck editor's other fields.
 * @param {object} props
 * @param {{ magic: string, count: number }[]} props.dicepool
 * @param {function(string, number): void} props.onChange called with a magic and the change
 */
function DiceSelector({ dicepool, onChange }) {
    const total = dicepool.reduce((sum, d) => sum + d.count, 0);
    const full = total >= playerDiceCount;

    return (
        <Form.Group as={Row} className='dice-selector' role='group' aria-labelledby='dice-label'>
            <Form.Label column sm='3' as='div' id='dice-label'>
                Dice ({total}/{playerDiceCount})
            </Form.Label>
            <Col className='dice-selector-magics'>
                {playerMagics.map((magic) => {
                    const count = dicepool.find((d) => d.magic === magic)?.count || 0;
                    const name = capitalise(magic);

                    return (
                        <div key={magic} className={`dice-selector-magic${count ? '' : ' none'}`}>
                            <button
                                type='button'
                                title={`Add a ${name} die`}
                                aria-label={`Add a ${name} die`}
                                disabled={full}
                                onClick={() => onChange(magic, 1)}
                            >
                                <FontAwesomeIcon icon={faPlus} />
                            </button>
                            <span className={`dice-selector-die ${magic}`} title={name}>
                                <span className={`phg-${magic}-power`} />
                            </span>
                            <span className='dice-selector-count' aria-label={`${name} dice`}>
                                {count}
                            </span>
                            <button
                                type='button'
                                title={`Take away a ${name} die`}
                                aria-label={`Take away a ${name} die`}
                                disabled={count === 0}
                                onClick={() => onChange(magic, -1)}
                            >
                                <FontAwesomeIcon icon={faMinus} />
                            </button>
                        </div>
                    );
                })}
            </Col>
        </Form.Group>
    );
}

DiceSelector.displayName = 'DiceSelector';

export default DiceSelector;
