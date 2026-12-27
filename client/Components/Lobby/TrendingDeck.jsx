import React, { useEffect, useMemo, useState } from 'react';
import { faClone, faPlay, faThumbsUp } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Button } from 'react-bootstrap';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';

import DeckDice from '../Decks/DeckDice';
import { hydrateDeck } from '../Decks/deckBuilder.mjs';
import { loadTrendingDeck, setPlayDeck } from '../../redux/actions';
import '../Decks/DeckList.scss';
import './TrendingDeck.scss';

// The published deck on the home screen: the one a deck manager has pinned, or else the one that most
// players used lately. If nobody has used one, that is the newest. The heading says which it is. Nothing is shown until it has loaded, or if there is none.
const TrendingDeck = () => {
    const dispatch = useDispatch();
    const cards = useSelector((state) => state.cards.cards);
    const user = useSelector((state) => state.account.user);
    const playDeck = useSelector((state) => state.lobby.playDeck);
    const [loaded, setLoaded] = useState();

    useEffect(() => {
        let current = true;
        dispatch(loadTrendingDeck()).then((response) => {
            if (current) {
                setLoaded(response?.deck);
            }
        });

        return () => {
            current = false;
        };
    }, [dispatch]);

    const hasCards = Object.keys(cards || {}).length > 0;
    const deck = useMemo(
        () => (hasCards && loaded ? hydrateDeck(loaded, cards) : undefined),
        [hasCards, loaded, cards]
    );
    if (!deck) {
        return null;
    }

    let title = 'Newly published deck';
    if (loaded.pinnedUntil) {
        title = 'Deck of the week';
    } else if (deck.players > 0) {
        title = 'Trending now';
    }

    const name = deck.name || 'Unnamed deck';
    const phoenixborn = deck.phoenixborn[0];
    const attribution = [phoenixborn.card.name, deck.username && `by ${deck.username}`];
    const stats = [
        {
            icon: faPlay,
            count: deck.games,
            nouns: ['game', 'games'],
            title: 'Games played with this deck in the last 60 days'
        },
        {
            icon: faClone,
            count: deck.copies,
            nouns: ['copy', 'copies'],
            title: 'Players who copied this deck in the last 60 days'
        },
        {
            icon: faThumbsUp,
            count: deck.likes,
            nouns: ['like', 'likes'],
            title: 'Players who like this deck'
        }
    ].filter(({ count }) => count > 0);
    const canPlay = user && deck.status.legalToPlay && playDeck?.id !== deck.shareId;

    return (
        <div className='lobby-card trending-deck'>
            <div className='lobby-header'>
                <span className='trending-deck-title'>{title}</span>
                <Link
                    className='trending-deck-more'
                    to='/decks/published'
                    aria-label='More published decks'
                >
                    More &gt;
                </Link>
            </div>
            <div className='trending-deck-body'>
                <div className='trending-deck-pb'>
                    <div className={`decklist-entry-image ${phoenixborn.id}`} />
                    {canPlay && (
                        <Button
                            variant='success'
                            size='sm'
                            title='Play this deck in the next game you start or join'
                            onClick={() => dispatch(setPlayDeck({ id: deck.shareId, name }))}
                        >
                            <FontAwesomeIcon icon={faPlay} /> Play
                        </Button>
                    )}
                </div>
                <div className='trending-deck-info'>
                    <Link to={`/decks/shared?id=${encodeURIComponent(deck.shareId)}`}>{name}</Link>
                    <DeckDice deck={deck} />
                    <div className='win-rate'>{attribution.filter(Boolean).join(', ')}</div>
                    {stats.length > 0 && (
                        <div className='win-rate trending-deck-stats'>
                            {stats.map(({ icon, count, nouns, title }) => (
                                <span key={title} title={title}>
                                    <FontAwesomeIcon icon={icon} /> {count}{' '}
                                    {nouns[count === 1 ? 0 : 1]}
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

TrendingDeck.displayName = 'TrendingDeck';

export default TrendingDeck;
