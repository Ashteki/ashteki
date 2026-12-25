import React, { useEffect, useMemo, useState } from 'react';
import { Form } from 'react-bootstrap';
import { PaginationControl } from 'react-bootstrap-pagination-control';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import classNames from 'classnames';
import dayjs from 'dayjs';
import debounce from 'lodash.debounce';

import DeckDice from './DeckDice';
import DeckFilter from './DeckFilter';
import { hydrateDeck } from './deckBuilder.mjs';
import { loadPublishedDecks } from '../../redux/actions';
import './DeckList.scss';
import '../../pages/Decks.scss';

const pageSize = 20;

const playersText = (players, sort) =>
    `Used by ${players} player${players === 1 ? '' : 's'}` +
    (sort === 'popular' ? ' in the last 60 days' : '');

// The decks players have published, with filters. A deck links to its shared deck page, or with
// onDeckSelected (the deck picker) a click on it calls that with the deck.
const PublishedDeckList = ({ onDeckSelected }) => {
    const dispatch = useDispatch();
    const cards = useSelector((state) => state.cards.cards);
    const [name, setName] = useState('');
    const [pb, setPb] = useState('');
    const [sort, setSort] = useState('popular');
    const [page, setPage] = useState(1);
    const [result, setResult] = useState();
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let current = true;
        dispatch(loadPublishedDecks({ name, pb, sort, page, pageSize })).then((response) => {
            if (current) {
                setFailed(!response);
                // with the sort they were loaded with, which says what their players count
                setResult(response && { ...response, sort });
            }
        });

        return () => {
            current = false;
        };
    }, [name, pb, sort, page, dispatch]);

    const onNameChange = useMemo(
        () =>
            debounce((event) => {
                setName(event.target.value);
                setPage(1);
            }, 500),
        []
    );
    useEffect(() => () => onNameChange.cancel(), [onNameChange]);

    // the card data loads when the site opens; the decks are shown with it
    const hasCards = Object.keys(cards || {}).length > 0;
    const decks = useMemo(
        () => hasCards && result?.decks.map((deck) => hydrateDeck(deck, cards)),
        [hasCards, result, cards]
    );

    const renderDeck = (deck) => {
        const title = deck.name || 'Unnamed deck';
        const canSelect = onDeckSelected && deck.status.legalToPlay;

        return (
            <div
                key={deck.shareId}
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
                        <div className='win-rate'>
                            By {deck.username}, {dayjs(deck.published).format('D MMM YYYY')}.{' '}
                            {playersText(deck.players, result.sort)}.
                            {deck.basedOn && ` Based on a deck by ${deck.basedOn}.`}
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <>
            <DeckFilter
                onNameChange={onNameChange}
                onPbChange={(event) => {
                    setPb(event.target.value);
                    setPage(1);
                }}
            />
            <Form.Select
                className='my-2 w-auto'
                aria-label='Order'
                value={sort}
                onChange={(event) => {
                    setSort(event.target.value);
                    setPage(1);
                }}
            >
                <option value='popular'>Popular now</option>
                <option value='alltime'>Most used</option>
                <option value='newest'>Newest</option>
            </Form.Select>
            {failed && <div>The published decks could not be loaded.</div>}
            {!failed && !decks && <div>Loading decks...</div>}
            {decks?.length === 0 && <div>No published decks found.</div>}
            <div className='deck-list'>{decks && decks.map(renderDeck)}</div>
            {result?.numDecks > pageSize && (
                <div className='pagination-wrapper'>
                    <PaginationControl
                        page={page}
                        between={4}
                        total={result.numDecks}
                        limit={pageSize}
                        changePage={setPage}
                        ellipsis={1}
                    />
                </div>
            )}
        </>
    );
};

PublishedDeckList.displayName = 'PublishedDeckList';

export default PublishedDeckList;
