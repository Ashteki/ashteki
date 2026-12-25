import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import dayjs from 'dayjs';

import DeckListEx from './DeckListEx';
import LikeDeckButton from './LikeDeckButton';
import PublishedDeckRow from './PublishedDeckRow';
import { loadLikedDecks, saveDeck } from '../../redux/actions';
import './DeckList.scss';

const countText = (count, singular) => `${count} ${singular}${count === 1 ? '' : 's'}`;

// the text about a deck; its likes are left out where a like button shows them
const getDetails = (deck, sort, showLikes = true) => {
    const details = [
        `${deck.username ? `By ${deck.username}, ` : ''}${dayjs(deck.published).format('D MMM YYYY')}`
    ];
    if (deck.players !== undefined) {
        details.push(
            `Used by ${countText(deck.players, 'player')}` +
                (sort === 'popular' ? ' in the last 60 days' : '')
        );
    }
    if (showLikes) {
        details.push(countText(deck.likes, 'like'));
    }
    if (deck.basedOn) {
        details.push(`Based on a deck by ${deck.basedOn}`);
    }
    if (deck.withdrawn) {
        details.push('Withdrawn by its owner');
    } else if (deck.listedShareId) {
        details.push('There is a newer version');
    }

    return `${details.join('. ')}.`;
};

const getHref = (deck) => `/decks/shared?id=${encodeURIComponent(deck.shareId)}`;

// the shareId has the server record where the copy came from
const cloneAction = (deck) => saveDeck({ ...deck, _id: undefined }, { shareId: deck.shareId });

// Published decks with their cards, as the precons are shown, each linking to its page. A logged-in
// user can play, like and clone them.
const PublishedDeckCards = ({ decks, sort, allLiked }) => {
    const dispatch = useDispatch();
    const username = useSelector((state) => state.account.user?.username);
    // the shareIds of the decks the user likes, once loaded
    const [likedIds, setLikedIds] = useState();

    // one request for the whole list, again for each page of it as likes may have changed
    useEffect(() => {
        if (!username || allLiked) {
            return;
        }

        let current = true;
        dispatch(loadLikedDecks()).then((response) => {
            if (current && response) {
                setLikedIds(new Set(response.decks.map((deck) => deck.shareId)));
            }
        });

        return () => {
            current = false;
        };
    }, [decks, username, allLiked, dispatch]);

    const canLike = (deck) => !!username && (allLiked || deck.username !== username);
    const renderButtons = (deck) =>
        canLike(deck) && (
            <LikeDeckButton
                shareId={deck.shareId}
                withdrawn={!!deck.withdrawn}
                initialLike={{
                    canLike: true,
                    liked: allLiked || likedIds?.has(deck.shareId),
                    likes: deck.likes
                }}
            />
        );

    return (
        <DeckListEx
            decks={decks}
            getHref={getHref}
            getDetails={(deck) => getDetails(deck, sort, !canLike(deck))}
            renderButtons={renderButtons}
            cloneAction={cloneAction}
        />
    );
};

// Published decks: with their cards, or with onDeckSelected (the deck picker) as compact rows, where a
// click on a deck calls that with it. sort is the one the decks were loaded with, which says what their
// players count. allLiked says that the user likes all of them.
const PublishedDeckEntries = ({ decks, sort, allLiked, onDeckSelected }) => {
    if (!onDeckSelected) {
        return <PublishedDeckCards decks={decks} sort={sort} allLiked={allLiked} />;
    }

    return (
        <div className='deck-list'>
            {decks.map((deck) => (
                <PublishedDeckRow
                    key={deck.shareId}
                    deck={deck}
                    details={getDetails(deck, sort)}
                    onDeckSelected={onDeckSelected}
                />
            ))}
        </div>
    );
};

PublishedDeckEntries.displayName = 'PublishedDeckEntries';

export default PublishedDeckEntries;
