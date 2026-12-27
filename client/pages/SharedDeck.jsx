import React, { useEffect, useMemo, useState } from 'react';
import { Button, Col } from 'react-bootstrap';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import dayjs from 'dayjs';

import AlertPanel from '../Components/Site/AlertPanel.jsx';
import DeckHeader from '../Components/Decks/DeckHeader';
import LikeDeckButton from '../Components/Decks/LikeDeckButton';
import DeckSummary from '../Components/Decks/DeckSummary';
import { hydrateDeck } from '../Components/Decks/deckBuilder.mjs';
import {
    deleteDeckShare,
    loadSharedDeck,
    pinDeck,
    removePublishedDeck,
    saveDeck,
    setPlayDeck,
    unpinDeck
} from '../redux/actions';
import './SharedDeck.scss';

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
    const hasToken = useSelector((state) => !!state.auth.token);
    const isPlaying = useSelector((state) => !!state.lobby.currentGame?.started);

    useEffect(() => {
        if (!shareId) {
            return;
        }

        let current = true;
        setShared(undefined);
        setFailed(false);
        const load = async () => {
            // without the login first: most decks don't need it, and an expired one would send the
            // viewer to the login page
            let response = await dispatch(loadSharedDeck(shareId));
            if (current && !response && hasToken) {
                response = await dispatch(loadSharedDeck(shareId, true));
            }

            if (!current) {
                return;
            }

            if (response?.deck) {
                setShared(response.deck);
            } else {
                setFailed(true);
            }
        };
        load();

        return () => {
            current = false;
        };
    }, [shareId, hasToken, dispatch]);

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
        const response = await dispatch(saveDeck({ ...deck, _id: undefined }, { shareId }));
        setCopying(false);
        if (response) {
            navigate(isChimera ? '/decks/chimera' : '/decks');
        }
    };

    const handlePlay = () => {
        dispatch(setPlayDeck({ id: shareId, name: deck.name || 'Unnamed deck' }));
        navigate('/play');
    };

    const isOwner = !!user && user.username === shared.username;
    const isDeckManager = !!user?.permissions?.canVerifyDecks;
    const isListed = shared.published && !shared.withdrawn;
    const remove = async (question, action) => {
        if (!confirm(question)) {
            return;
        }

        if (await dispatch(action)) {
            navigate('/decks/published');
        } else {
            toast.error('The deck could not be removed');
        }
    };
    const handleWithdraw = () =>
        remove(
            'Withdraw this deck from the published decks? Players who have copied, played or liked it keep it.',
            deleteDeckShare(shareId)
        );
    const handlePin = async () => {
        const response = await dispatch(shared.pinnedUntil ? unpinDeck(shareId) : pinDeck(shareId));
        if (response) {
            setShared((deck) => ({ ...deck, pinnedUntil: response.pinnedUntil }));
        } else {
            toast.error('The pin could not be changed');
        }
    };
    const handleRemove = () =>
        remove(
            'Remove this deck, and every shared version of it, for everyone? This cannot be undone.',
            removePublishedDeck(shareId)
        );

    return (
        <Col lg={{ span: 8, offset: 2 }} className='full-height'>
            <div className='lobby-card'>
                <div className='lobby-header'>{isListed ? 'Published deck' : 'Shared deck'}</div>
                <div className='d-flex flex-wrap justify-content-center align-items-center gap-2'>
                    {user && !isPlaying && shared.published && deck.status.legalToPlay && (
                        <Button variant='success' size='sm' onClick={handlePlay}>
                            Play this deck
                        </Button>
                    )}
                    {user ? (
                        <Button variant='primary' size='sm' onClick={handleCopy} disabled={copying}>
                            Copy to my decks
                        </Button>
                    ) : (
                        <span>Log in to copy it to your decks.</span>
                    )}
                    {user && !isOwner && shared.published && (
                        <LikeDeckButton shareId={shareId} withdrawn={!!shared.withdrawn} />
                    )}
                    {isOwner && isListed && (
                        <Button variant='danger' size='sm' onClick={handleWithdraw}>
                            Withdraw
                        </Button>
                    )}
                    {isListed && isDeckManager && (
                        <Button
                            variant='primary'
                            size='sm'
                            title={
                                shared.pinnedUntil
                                    ? 'Show the most popular deck on the home page again'
                                    : 'Show this deck on the home page for a week, in place of the most popular one or any other pinned deck'
                            }
                            onClick={handlePin}
                        >
                            {shared.pinnedUntil ? 'Unpin from home page' : 'Pin to home page'}
                        </Button>
                    )}
                    {!isOwner && shared.published && isDeckManager && (
                        <Button variant='danger' size='sm' onClick={handleRemove}>
                            Remove for everyone
                        </Button>
                    )}
                    {(!user || isOwner) && shared.likes > 0 && (
                        <span>
                            {shared.likes} like{shared.likes === 1 ? '' : 's'}
                        </span>
                    )}
                </div>
                {shared.pinnedUntil && isDeckManager && (
                    <p className='text-center'>
                        Pinned to the home page until{' '}
                        {dayjs(shared.pinnedUntil).format('D MMMM YYYY, HH:mm')}.
                    </p>
                )}
                {deck.withdrawn && (
                    <p className='text-center'>
                        This deck has been withdrawn. Only its owner and the players who have
                        copied, played or liked it can see it.
                    </p>
                )}
                {deck.listedShareId && (
                    <p className='text-center'>
                        There is a{' '}
                        <Link to={`/decks/shared?id=${encodeURIComponent(deck.listedShareId)}`}>
                            newer version
                        </Link>{' '}
                        of this deck.
                    </p>
                )}
                <div className='shared-deck'>
                    <DeckHeader deck={deck} />
                    <DeckSummary deck={deck} editMode={true} />
                </div>
                <div className='text-center'>
                    {isListed ? 'Published' : 'Shared'} {deck.username && `by ${deck.username} `}on{' '}
                    {dayjs(isListed ? shared.published : deck.shared).format('D MMMM YYYY')}.
                    {deck.basedOn && ` Based on a deck by ${deck.basedOn}.`}
                </div>
            </div>
        </Col>
    );
}

SharedDeck.displayName = 'SharedDeck';

export default SharedDeck;
