import React, { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faThumbsUp } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';

import { likeDeck, loadDeckLike, unlikeDeck } from '../../redux/actions';

// Likes a published deck, or takes the like back. For a logged-in user; it shows nothing when they
// can't like the deck (their own, or one that isn't published).
const LikeDeckButton = ({ shareId, withdrawn, className = 'btn btn-primary btn-sm' }) => {
    const dispatch = useDispatch();
    const [like, setLike] = useState();
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let current = true;
        setLike(undefined);
        dispatch(loadDeckLike(shareId)).then((response) => {
            if (current) {
                setLike(response);
            }
        });

        return () => {
            current = false;
        };
    }, [shareId, dispatch]);

    if (!like?.canLike) {
        return null;
    }

    const handleClick = async () => {
        if (
            like.liked &&
            withdrawn &&
            !confirm(
                'This deck has been withdrawn. Without your like you can only see it if you have copied or played it. Take your like back?'
            )
        ) {
            return;
        }

        setBusy(true);
        const response = await dispatch(like.liked ? unlikeDeck(shareId) : likeDeck(shareId));
        setBusy(false);
        if (response) {
            setLike(response);
        } else {
            toast.error('Your like could not be saved');
        }
    };

    return (
        <button
            className={className}
            onClick={handleClick}
            disabled={busy}
            aria-pressed={like.liked}
            title={like.liked ? 'Take your like back' : 'Like this deck, and keep it in Liked'}
        >
            <FontAwesomeIcon icon={faThumbsUp} /> {like.liked ? 'Liked' : 'Like'} ({like.likes})
        </button>
    );
};

LikeDeckButton.displayName = 'LikeDeckButton';

export default LikeDeckButton;
