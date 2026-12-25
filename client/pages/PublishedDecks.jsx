import React, { useEffect, useMemo, useState } from 'react';
import { Col, Form } from 'react-bootstrap';
import { PaginationControl } from 'react-bootstrap-pagination-control';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import debounce from 'lodash.debounce';

import Panel from '../Components/Site/Panel';
import DeckDice from '../Components/Decks/DeckDice';
import DeckFilter from '../Components/Decks/DeckFilter';
import { hydrateDeck } from '../Components/Decks/deckBuilder.mjs';
import { loadPublishedDecks } from '../redux/actions';
import '../Components/Decks/DeckList.scss';
import './Decks.scss';

const pageSize = 20;

const copiesText = (copies, sort) =>
    `Copied by ${copies} player${copies === 1 ? '' : 's'}` +
    (sort === 'popular' ? ' in the last 60 days' : '');

// The decks players have published (/decks/published), for anyone to see. A deck opens on its
// shared deck page, where it can be copied.
function PublishedDecks() {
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
                // with the sort they were loaded with, which says what their copies count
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
        <Col lg={{ span: 8, offset: 2 }} className='full-height'>
            <Panel title='Published decks'>
                <p>
                    Decks that players have published. To add yours, open it in your decks, share it
                    and choose Publish.
                </p>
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
                    <option value='alltime'>Most copied</option>
                    <option value='newest'>Newest</option>
                </Form.Select>
                {failed && <div>The published decks could not be loaded.</div>}
                {!failed && !decks && <div>Loading decks...</div>}
                {decks?.length === 0 && <div>No published decks found.</div>}
                <div className='deck-list'>
                    {decks &&
                        decks.map((deck) => (
                            <div key={deck.shareId} className='decklist-card card'>
                                <div className='decklist-accordion-header card-header'>
                                    <div
                                        className={`decklist-entry-image ${deck.phoenixborn[0].id}`}
                                        title={deck.phoenixborn[0].card.name}
                                    />
                                    <div>
                                        <Link
                                            to={`/decks/shared?id=${encodeURIComponent(deck.shareId)}`}
                                        >
                                            {deck.name || 'Unnamed deck'}
                                        </Link>{' '}
                                        <span>{deck.phoenixborn[0].card.name}</span>
                                        <DeckDice deck={deck} />
                                        <div className='win-rate'>
                                            By {deck.username},{' '}
                                            {dayjs(deck.published).format('D MMM YYYY')}.{' '}
                                            {copiesText(deck.copies, result.sort)}.
                                            {deck.basedOn && ` Based on a deck by ${deck.basedOn}.`}
                                        </div>
                                    </div>
                                </div>
                            </div>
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
            </Panel>
        </Col>
    );
}

PublishedDecks.displayName = 'PublishedDecks';

export default PublishedDecks;
