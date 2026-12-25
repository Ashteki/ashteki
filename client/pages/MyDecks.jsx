import React, { useEffect, useMemo, useState } from 'react';
import { shallowEqual, useSelector, useDispatch } from 'react-redux';
import { Col, Form, Row } from 'react-bootstrap';
import { PaginationControl } from 'react-bootstrap-pagination-control';
import { Link } from 'react-router-dom';
import debounce from 'lodash.debounce';

import DeckFilter from '../Components/Decks/DeckFilter';
import DeckList from '../Components/Decks/DeckList';
import { DeckTagChips } from '../Components/Decks/DeckTags.jsx';
import { AllDecks, choiceFilters, validChoice } from '../Components/Decks/deckTagRules.mjs';
import ViewDeck from '../Components/Decks/ViewDeck';
import ApiStatus from '../Components/Site/ApiStatus';
import { Decks } from '../redux/types';
import { clearApiStatus, loadDeckTags, loadDecks } from '../redux/actions';

// The My Decks section of the decks page (/decks): the user's decks, and the selected one
const MyDecks = () => {
    const dispatch = useDispatch();
    const apiState = useSelector((state) => {
        const retState = state.api[Decks.DeleteDeck];

        if (retState && retState.success) {
            retState.message = 'Deck deleted successfully';

            setTimeout(() => {
                dispatch(clearApiStatus(Decks.DeleteDeck));
            }, 1000);
        }

        return retState;
    });
    // on a page load, Application restores the login after this page's effects have run
    const hasToken = useSelector((state) => !!state.auth.token);
    const loggedOut = !hasToken && !localStorage.getItem('refreshToken');
    const [pbFilter, setPbFilter] = useState('');
    const [nameFilter, setNameFilter] = useState('');
    const [tagChoice, setTagChoice] = useState(AllDecks);
    const [pageNumber, setPageNumber] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    const { myDecks, numDecks, selectedDeck, deckReload, deckTags } = useSelector(
        (state) => ({
            myDecks: state.cards.decks,
            numDecks: state.cards.numDecks,
            selectedDeck: state.cards.selectedDeck,
            deckReload: state.cards.deckReload,
            deckTags: state.cards.deckTags
        }),
        shallowEqual
    );
    // the selected deck can be one from another page, such as a precon, until the decks load
    const shownDeck = myDecks?.some((deck) => deck._id === selectedDeck?._id) && selectedDeck;

    // ViewDeck and DeckHeader load the counts again when a deck is copied, deleted or favourited
    useEffect(() => {
        if (hasToken) {
            dispatch(loadDeckTags());
        }
    }, [dispatch, deckReload, hasToken]);

    // a tag that no deck has any more (its last deck untagged or deleted) shows all decks again
    useEffect(() => {
        if (deckTags) {
            setTagChoice((choice) => validChoice(choice, deckTags));
        }
    }, [deckTags]);

    useEffect(() => {
        if (!hasToken) {
            return;
        }

        dispatch(
            loadDecks({
                pageSize: pageSize,
                page: pageNumber,
                sort: 'lastUpdated',
                sortDir: 'desc',
                filter: [
                    { name: 'pb', value: pbFilter },
                    { name: 'name', value: nameFilter },
                    ...choiceFilters(tagChoice)
                ]
            })
        );
    }, [nameFilter, pbFilter, tagChoice, dispatch, deckReload, hasToken, pageNumber, pageSize]);

    const onNameChange = useMemo(
        () =>
            debounce((event) => {
                setNameFilter(event.target.value);
                setPageNumber(1);
            }, 500),
        []
    );
    useEffect(() => () => onNameChange.cancel(), [onNameChange]);

    const onPbChange = (event) => {
        setPbFilter(event.target.value);
        setPageNumber(1);
    };

    const onTagChoice = (choice) => {
        setTagChoice(choice);
        setPageNumber(1);
    };

    if (loggedOut) {
        return (
            <p>
                <Link to='/login'>Log in</Link> to see your decks.
            </p>
        );
    }

    return (
        <>
            <ApiStatus
                state={apiState}
                onClose={() => dispatch(clearApiStatus(Decks.DeleteDeck))}
            />
            <DeckFilter onNameChange={onNameChange} onPbChange={onPbChange} showButtons={true} />
            <DeckTagChips choice={tagChoice} onChange={onTagChoice} />
            <Row>
                <Col lg={6}>
                    <DeckList decks={myDecks} showWinRate={true} allowInvalidSelection={true} />
                    {myDecks?.length > 0 && (
                        <div className='pagination-wrapper'>
                            <PaginationControl
                                page={pageNumber}
                                between={4}
                                total={numDecks}
                                limit={pageSize}
                                changePage={setPageNumber}
                                ellipsis={1}
                            />
                            <Form.Select
                                size='sm'
                                className='page-size'
                                aria-label='Decks per page'
                                value={pageSize}
                                onChange={(e) => {
                                    setPageSize(Number(e.target.value));
                                    setPageNumber(1);
                                }}
                            >
                                <option value='10'>10 per page</option>
                                <option value='20'>20 per page</option>
                                <option value='30'>30 per page</option>
                            </Form.Select>
                        </div>
                    )}
                </Col>
                <Col lg={6}>{shownDeck && <ViewDeck deck={shownDeck} allowEdit={true} />}</Col>
            </Row>
        </>
    );
};

MyDecks.displayName = 'MyDecks';

export default MyDecks;
