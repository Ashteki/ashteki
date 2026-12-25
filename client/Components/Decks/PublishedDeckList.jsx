import React, { useEffect, useMemo, useState } from 'react';
import { Form } from 'react-bootstrap';
import { PaginationControl } from 'react-bootstrap-pagination-control';
import { useDispatch, useSelector } from 'react-redux';
import debounce from 'lodash.debounce';

import DeckFilter from './DeckFilter';
import PublishedDeckRow from './PublishedDeckRow';
import { hydrateDeck } from './deckBuilder.mjs';
import { loadPublishedDecks } from '../../redux/actions';
import './DeckList.scss';
import '../../pages/Decks.scss';

const pageSize = 20;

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
                <option value='liked'>Most liked</option>
                <option value='newest'>Newest</option>
            </Form.Select>
            {failed && <div>The published decks could not be loaded.</div>}
            {!failed && !decks && <div>Loading decks...</div>}
            {decks?.length === 0 && <div>No published decks found.</div>}
            <div className='deck-list'>
                {decks &&
                    decks.map((deck) => (
                        <PublishedDeckRow
                            key={deck.shareId}
                            deck={deck}
                            sort={result.sort}
                            onDeckSelected={onDeckSelected}
                        />
                    ))}
            </div>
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
