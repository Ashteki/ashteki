import React, { useMemo, useReducer, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { Form, Col, Row, ToggleButton, ToggleButtonGroup } from 'react-bootstrap';
import { Typeahead } from 'react-bootstrap-typeahead';
import TextArea from '../Form/TextArea.jsx';
import DeckHeader from './DeckHeader';
import DeckSummary from './DeckSummary';
import DeckCardBrowser from './DeckCardBrowser.jsx';
import DiceSelector from './DiceSelector.jsx';
import FirstFiveSelector from './FirstFiveSelector.jsx';
import { emptyFilter } from '../Cards/CardFilters.jsx';
import {
    addCardDice,
    buildDeck,
    changeCardCount,
    changeDiceCount,
    formatCardList,
    formatDiceList,
    hydrateDeck,
    isDeckCard,
    isForDeckKind,
    parseCardList,
    parseDiceList,
    setFirstFive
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
        case 'changeCount': {
            const cardsText = changeCardCount(
                draft.cardsText,
                action.card,
                action.change,
                action.cardPool
            );
            // in browse mode, an added card brings the dice it needs, if there's room for them
            const diceText =
                action.addDice && cardsText !== draft.cardsText
                    ? formatDiceList(addCardDice(parseDiceList(draft.diceText), action.card))
                    : draft.diceText;

            return { ...draft, cardsText, diceText };
        }
        case 'setFirstFive':
            return {
                ...draft,
                cardsText: setFirstFive(
                    draft.cardsText,
                    action.card,
                    action.inFirstFive,
                    action.cardPool
                )
            };
        case 'changeDice':
            return {
                ...draft,
                diceText: formatDiceList(
                    changeDiceCount(parseDiceList(draft.diceText), action.magic, action.change)
                )
            };
        default:
            return draft;
    }
}

/**
 * Edits a deck and shows it as it stands. The text boxes are what the user edits: the deck is
 * worked out from them on each render, and saved in the stored shape. Instead of the text boxes
 * the user can show a card browser or a dice selector, which change the text, or the deck's
 * description.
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
    // 'text', 'browse' (the card browser), 'firstfive' (the first five selector), 'dice'
    // (the dice selector) or 'description'
    const [mode, setMode] = useState('text');
    const [browseFilter, setBrowseFilter] = useState(() =>
        emptyFilter(isChimera ? 'chimera' : 'player')
    );

    // The cards this kind of deck can use, leaving out restricted cards for most users
    const cardPool = useMemo(
        () =>
            Object.values(cardsById).filter(
                (card) =>
                    (!card.restricted || user?.permissions?.playtester) &&
                    isForDeckKind(card, isChimera)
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
    const modes = [
        { value: 'text', label: 'Text entry' },
        { value: 'browse', label: 'Browse cards' },
        // a chimera has no first five, and its dice are fixed
        ...(isChimera
            ? []
            : [
                  { value: 'firstfive', label: 'First five' },
                  { value: 'dice', label: 'Dice' }
              ]),
        { value: 'description', label: 'Description' }
    ];
    const lookupCards = useMemo(() => cardPool.filter(isDeckCard), [cardPool]);
    const cardEntries = useMemo(
        () => parseCardList(draft.cardsText, cardPool),
        [draft.cardsText, cardPool]
    );
    const cardCounts = useMemo(
        () => Object.fromEntries(cardEntries.map((e) => [e.id, e.count])),
        [cardEntries]
    );

    const deckToSave = useMemo(
        () =>
            buildDeck(
                deck,
                {
                    name: draft.name,
                    phoenixborn: draft.phoenixborn,
                    cards: cardEntries,
                    // a chimera's dice are fixed
                    dicepool: isChimera ? deck.dicepool : parseDiceList(draft.diceText),
                    notes: draft.notes
                },
                cardsById
            ),
        [deck, draft, cardEntries, cardsById, isChimera]
    );
    const deckToShow = useMemo(() => hydrateDeck(deckToSave, cardsById), [deckToSave, cardsById]);

    const setField = (field) => (event) =>
        dispatch({ type: 'set', field, value: event.target.value });
    const changeCount = (card, change, addDice = false) =>
        dispatch({ type: 'changeCount', card, change, cardPool, addDice });
    const changeFirstFive = (card, inFirstFive) =>
        dispatch({ type: 'setFirstFive', card, inFirstFive, cardPool });

    function onAddCard(event) {
        event.preventDefault();

        const count = parseInt(numberToAdd);
        if (!cardToAdd || !(count > 0)) {
            return;
        }

        changeCount(cardToAdd, count);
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
                            <ToggleButtonGroup
                                name='card-mode'
                                type='radio'
                                value={mode}
                                className='card-mode'
                            >
                                {modes.map((m) => (
                                    <ToggleButton
                                        key={m.value}
                                        id={`card-mode-${m.value}`}
                                        value={m.value}
                                        onChange={() => setMode(m.value)}
                                        className='mini'
                                    >
                                        {m.label}
                                    </ToggleButton>
                                ))}
                            </ToggleButtonGroup>
                            {mode === 'browse' && (
                                <DeckCardBrowser
                                    cardPool={cardPool}
                                    filter={browseFilter}
                                    onFilterChange={setBrowseFilter}
                                    counts={cardCounts}
                                    leaderId={draft.phoenixborn}
                                    onAdd={(card) => changeCount(card, 1, !isChimera)}
                                    onRemove={(card) => changeCount(card, -1)}
                                    onChooseLeader={(card) =>
                                        dispatch({
                                            type: 'set',
                                            field: 'phoenixborn',
                                            value: card.stub
                                        })
                                    }
                                />
                            )}
                            {mode === 'text' && (
                                <>
                                    <h4>
                                        You can type card names and quantities into the box below,
                                        or add them using this lookup box.
                                        {!isChimera &&
                                            ' Add ff after a name to put the card in your first five.'}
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
                                            <button className='btn btn-primary' onClick={onAddCard}>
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
                                </>
                            )}
                            {mode === 'firstfive' && (
                                <FirstFiveSelector
                                    cards={deckToShow.cards}
                                    onChange={changeFirstFive}
                                />
                            )}
                            {mode === 'dice' && (
                                <DiceSelector
                                    dicepool={deckToSave.dicepool}
                                    onChange={(magic, change) =>
                                        dispatch({ type: 'changeDice', magic, change })
                                    }
                                />
                            )}
                            {mode === 'text' && (
                                <>
                                    <h4>
                                        Enter dice quantities into the box below, one per line e.g.
                                        3 Charm
                                    </h4>
                                    <TextArea
                                        label='Dice'
                                        rows={isChimera ? 2 : 4}
                                        value={
                                            isChimera
                                                ? formatDiceList(deck.dicepool)
                                                : draft.diceText
                                        }
                                        onChange={setField('diceText')}
                                        disabled={isChimera}
                                    />
                                </>
                            )}
                            {mode === 'description' && (
                                <Form.Group controlId='deckDescription'>
                                    <Form.Label>
                                        Describe the deck and how to play it. The description is
                                        included when you share or publish the deck.
                                    </Form.Label>
                                    <Form.Control
                                        as='textarea'
                                        rows={20}
                                        value={draft.notes}
                                        onChange={setField('notes')}
                                    />
                                </Form.Group>
                            )}

                            <div className='form-group mt-3 d-flex justify-content-center gap-2'>
                                <button
                                    type='submit'
                                    className='btn btn-success'
                                    onClick={onSaveClick}
                                    disabled={saving}
                                >
                                    Save Deck
                                </button>
                                <button className='btn btn-primary' onClick={onCancelClick}>
                                    Cancel
                                </button>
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
