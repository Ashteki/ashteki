import React, { useEffect, useMemo, useState } from 'react';
import { Button, Col } from 'react-bootstrap';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';

import AlertPanel from '../Components/Site/AlertPanel.jsx';
import Panel from '../Components/Site/Panel';
import DeckHeader from '../Components/Decks/DeckHeader';
import DeckSummary from '../Components/Decks/DeckSummary';
import { hydrateDeck } from '../Components/Decks/deckBuilder.mjs';
import { loadSharedDeck, saveDeck } from '../redux/actions';

// A deck someone has shared (/decks/shared?id=...): a snapshot anyone can see, and copy to their
// own decks if they are logged in
function SharedDeck({ shareId }) {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const [shared, setShared] = useState();
    const [failed, setFailed] = useState(false);
    const [copying, setCopying] = useState(false);
    const cards = useSelector((state) => state.cards.cards);
    const user = useSelector((state) => state.account.user);

    useEffect(() => {
        if (!shareId) {
            return;
        }

        let current = true;
        setShared(undefined);
        setFailed(false);
        dispatch(loadSharedDeck(shareId)).then((response) => {
            if (!current) {
                return;
            }

            if (response?.deck) {
                setShared(response.deck);
            } else {
                setFailed(true);
            }
        });

        return () => {
            current = false;
        };
    }, [shareId, dispatch]);

    const deck = useMemo(() => shared && hydrateDeck(shared, cards), [shared, cards]);

    if (!shareId || failed) {
        return (
            <AlertPanel
                message='This shared deck was not found. The link may be wrong, or its owner may have stopped sharing it.'
                type='error'
            />
        );
    }

    // the card data loads when the site opens; the deck is shown with it
    if (!deck || Object.keys(cards || {}).length === 0) {
        return <div>Loading deck...</div>;
    }

    const isChimera = deck.mode === 'chimera';
    const handleCopy = async () => {
        setCopying(true);
        const response = await dispatch(saveDeck({ ...deck, _id: undefined }));
        setCopying(false);
        if (response) {
            navigate(isChimera ? '/decks/chimera' : '/decks');
        }
    };

    return (
        <Col lg={{ span: 8, offset: 2 }} className='full-height'>
            <Panel title='Shared deck'>
                <p>
                    Shared by {deck.username} on {dayjs(deck.shared).format('D MMMM YYYY')}.{' '}
                    {user ? (
                        <Button
                            variant='primary'
                            className='def'
                            size='sm'
                            onClick={handleCopy}
                            disabled={copying}
                        >
                            Copy to my decks
                        </Button>
                    ) : (
                        <span>Log in to copy it to your decks.</span>
                    )}
                </p>
                <div className='lobby-card'>
                    <DeckHeader deck={deck} />
                    <DeckSummary deck={deck} editMode={true} />
                </div>
            </Panel>
        </Col>
    );
}

SharedDeck.displayName = 'SharedDeck';

export default SharedDeck;
