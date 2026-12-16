import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import DeckEditorPage from './DeckEditorPage.jsx';
import AlertPanel from '../Components/Site/AlertPanel.jsx';
import { loadDeck } from '../redux/actions';

// Edits the deck whose id is in the URL (/decks/edit?deckId=...), loading it from the server
function EditDeck({ deckId }) {
    const dispatch = useDispatch();
    const [deck, setDeck] = useState();
    const [failed, setFailed] = useState(false);
    // on a page load, Application restores the login after this page's effects have run
    // (only whether there is a token: a refreshed token mustn't reload the deck over the edits)
    const hasToken = useSelector((state) => !!state.auth.token);
    const loggedOut = !hasToken && !localStorage.getItem('refreshToken');

    useEffect(() => {
        if (!deckId || !hasToken) {
            return;
        }

        let current = true;
        setDeck(undefined);
        setFailed(false);
        dispatch(loadDeck(deckId)).then((response) => {
            if (!current) {
                return;
            }

            if (response?.deck) {
                setDeck(response.deck);
            } else {
                setFailed(true);
            }
        });

        return () => {
            current = false;
        };
    }, [deckId, dispatch, hasToken]);

    if (loggedOut) {
        return <AlertPanel message='Log in to edit your decks' type='error' />;
    }

    if (!deckId || failed) {
        return <AlertPanel message='The specified deck was not found' type='error' />;
    }

    if (!deck) {
        return <div>Loading deck...</div>;
    }

    return <DeckEditorPage key={deck._id} deck={deck} isChimera={deck.mode === 'chimera'} />;
}

EditDeck.displayName = 'EditDeck';

export default EditDeck;
