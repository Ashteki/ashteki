import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import PublishedDeckEntries from './PublishedDeckEntries';
import { hydrateDeck } from './deckBuilder.mjs';
import { loadLikedDecks } from '../../redux/actions';

// The published decks the user likes, latest like first, withdrawn ones too. onDeckSelected is as
// for PublishedDeckList.
const LikedDeckList = ({ onDeckSelected }) => {
    const dispatch = useDispatch();
    const cards = useSelector((state) => state.cards.cards);
    const [liked, setLiked] = useState();
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let current = true;
        dispatch(loadLikedDecks()).then((response) => {
            if (current) {
                setFailed(!response);
                setLiked(response?.decks);
            }
        });

        return () => {
            current = false;
        };
    }, [dispatch]);

    const hasCards = Object.keys(cards || {}).length > 0;
    const decks = useMemo(
        () => hasCards && liked?.map((deck) => hydrateDeck(deck, cards)),
        [hasCards, liked, cards]
    );

    if (failed) {
        return <div>Your liked decks could not be loaded.</div>;
    }

    if (!decks) {
        return <div>Loading decks...</div>;
    }

    if (decks.length === 0) {
        return (
            <div>
                You haven&apos;t liked any decks yet. Like one in the published decks, or after
                playing it.
            </div>
        );
    }

    return <PublishedDeckEntries decks={decks} allLiked onDeckSelected={onDeckSelected} />;
};

LikedDeckList.displayName = 'LikedDeckList';

export default LikedDeckList;
