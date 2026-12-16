import React, { useMemo, useReducer, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { Form, Col, Row } from 'react-bootstrap';
import { Typeahead } from 'react-bootstrap-typeahead';
import TextArea from '../Form/TextArea.jsx';
import DeckHeader from './DeckHeader';
import DeckSummary from './DeckSummary';
import {
    appendLine,
    buildDeck,
    cardListLine,
    formatCardList,
    formatDiceList,
    hydrateDeck,
    isDeckCard,
    parseCardList,
    parseDiceList
} from './deckBuilder.mjs';
import './DeckEditor.scss';

function initDraft(deck, cardsById) {
    return {
        name: deck.name || '',
        phoenixborn: deck.phoenixborn?.[0]?.id || '',
        cardsText: formatCardList(deck.cards, cardsById),
        diceText: formatDiceList(deck.dicepool),
        notes: deck.notes || ''
    };
}

function draftReducer(draft, action) {
    switch (action.type) {
        case 'set':
            return { ...draft, [action.field]: action.value };
        case 'addLine':
            return { ...draft, cardsText: appendLine(draft.cardsText, action.line) };
        default:
            return draft;
    }
}

/**
 * Edits a deck and shows it as it stands. The text boxes are what the user edits: the deck is
 * worked out from them on each render, and saved in the stored shape.
 * @param {object} props
 * @param {object} props.deck the deck to edit, in the stored shape (or hydrated)
 * @param {boolean} props.isChimera
 * @param {boolean} props.saving
 * @param {function(object): void} props.onSave called with the deck to save
 * @param {function(): void} props.onCancel
 */
function DeckEditor({ deck, isChimera, saving, onSave, onCancel }) {
    const typeaheadRef = useRef(null);
    const cardsById = useSelector((state) => state.cards.cards);
    const user = useSelector((state) => state.account.user);

    const [draft, dispatch] = useReducer(draftReducer, undefined, () => initDraft(deck, cardsById));
    const [numberToAdd, setNumberToAdd] = useState('1');
    const [cardToAdd, setCardToAdd] = useState(null);

    // The cards this kind of deck can use, leaving out restricted cards for most users
    const cardPool = useMemo(
        () =>
            Object.values(cardsById).filter(
                (card) =>
                    (!card.restricted || user?.permissions?.playtester) &&
                    (card.deckType === 'chimera') === !!isChimera
            ),
        [cardsById, user, isChimera]
    );
    const leaderCards = useMemo(
        () =>
            cardPool
                .filter((c) => c.type === (isChimera ? 'Chimera' : 'Phoenixborn'))
                .sort((a, b) => (a.name < b.name ? -1 : 1)),
        [cardPool, isChimera]
    );
    const lookupCards = useMemo(() => cardPool.filter(isDeckCard), [cardPool]);

    const deckToSave = useMemo(
        () =>
            buildDeck(
                deck,
                {
                    name: draft.name,
                    phoenixborn: draft.phoenixborn,
                    cards: parseCardList(draft.cardsText, cardPool),
                    // a chimera's dice are fixed
                    dicepool: isChimera ? deck.dicepool : parseDiceList(draft.diceText),
                    notes: draft.notes
                },
                cardsById
            ),
        [deck, draft, cardPool, cardsById, isChimera]
    );
    const deckToShow = useMemo(() => hydrateDeck(deckToSave, cardsById), [deckToSave, cardsById]);

    const setField = (field) => (event) =>
        dispatch({ type: 'set', field, value: event.target.value });

    function onAddCard(event) {
        event.preventDefault();

        const count = parseInt(numberToAdd);
        if (!cardToAdd || !(count > 0)) {
            return;
        }

        dispatch({ type: 'addLine', line: cardListLine(count, cardToAdd) });
        typeaheadRef.current.clear();
        setCardToAdd(null);
    }

    function onSaveClick(event) {
        event.preventDefault();
        onSave(deckToSave);
    }

    function onCancelClick(event) {
        event.preventDefault();
        onCancel();
    }

    return (
        <Row>
            <Col lg={6} className='full-height'>
                <div className='lobby-card'>
                    <div className='lobby-header'>Deck Editor</div>
                    <div className='deck-editor'>
                        <Form>
                            <Form.Group as={Row} controlId='deckName'>
                                <Form.Label column sm='3'>
                                    Deck Name
                                </Form.Label>
                                <Col>
                                    <Form.Control
                                        as='input'
                                        value={draft.name}
                                        onChange={setField('name')}
                                    />
                                </Col>
                            </Form.Group>
                            <Form.Group as={Row} controlId='phoenixborn'>
                                <Form.Label column sm='3'>
                                    {isChimera ? 'Chimera' : 'Phoenixborn'}
                                </Form.Label>
                                <Col>
                                    <Form.Control
                                        as='select'
                                        value={draft.phoenixborn}
                                        onChange={setField('phoenixborn')}
                                    >
                                        {leaderCards.map((c) => (
                                            <option key={c.stub} value={c.stub}>
                                                {c.name}
                                            </option>
                                        ))}
                                    </Form.Control>
                                </Col>
                            </Form.Group>
                            <h4>
                                You can type card names and quantities into the box below, or add
                                them using this lookup box.
                            </h4>

                            <Form.Group as={Row} controlId='cardLookup'>
                                <Form.Label column sm='3'>
                                    Card
                                </Form.Label>
                                <Col sm='4'>
                                    <Typeahead
                                        options={lookupCards}
                                        onChange={(selected) => setCardToAdd(selected[0])}
                                        labelKey={'name'}
                                        ref={typeaheadRef}
                                        id='cardtypeahead'
                                    />
                                </Col>
                                <Form.Label column sm='1'>
                                    Count
                                </Form.Label>
                                <Col sm='2'>
                                    <Form.Control
                                        as='input'
                                        value={numberToAdd}
                                        onChange={(e) => setNumberToAdd(e.target.value)}
                                    />
                                </Col>
                                <Col sm='2'>
                                    <button className='btn btn-primary def' onClick={onAddCard}>
                                        Add
                                    </button>
                                </Col>
                            </Form.Group>
                            <TextArea
                                label='Cards'
                                rows='10'
                                value={draft.cardsText}
                                onChange={setField('cardsText')}
                            />
                            <h4>
                                Enter dice quantities into the box below, one per line e.g. 3 Charm
                            </h4>
                            <TextArea
                                label='Dice'
                                rows={isChimera ? 2 : 4}
                                value={isChimera ? formatDiceList(deck.dicepool) : draft.diceText}
                                onChange={setField('diceText')}
                                disabled={isChimera}
                            />
                            <TextArea
                                label='Notes'
                                rows='4'
                                value={draft.notes}
                                onChange={setField('notes')}
                            />

                            <div className='form-group'>
                                <div className='offset-sm-3 col-sm-8'>
                                    <button
                                        type='submit'
                                        className='btn btn-success def'
                                        onClick={onSaveClick}
                                        disabled={saving}
                                    >
                                        Save Deck
                                    </button>
                                    <button className='btn btn-primary def' onClick={onCancelClick}>
                                        Cancel
                                    </button>
                                </div>
                            </div>
                        </Form>
                    </div>
                </div>
            </Col>
            <Col lg={6}>
                <div className='lobby-card'>
                    <DeckHeader deck={deckToShow} />
                    <DeckSummary deck={deckToShow} editMode={true} />
                </div>
            </Col>
        </Row>
    );
}

DeckEditor.displayName = 'DeckEditor';

export default DeckEditor;
