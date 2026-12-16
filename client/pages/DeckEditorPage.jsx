import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';

import DeckEditor from '../Components/Decks/DeckEditor.jsx';
import ApiStatus from '../Components/Site/ApiStatus.jsx';
import { clearApiStatus, saveDeck } from '../redux/actions';
import { Decks } from '../redux/types';

/**
 * The deck editor with saving: goes back to the deck list once the deck is saved, or on cancel.
 */
function DeckEditorPage({ deck, isChimera }) {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const [saving, setSaving] = useState(false);
    const saveStatus = useSelector((state) => state.api[Decks.SaveDeck]);
    const cardsLoaded = useSelector((state) => Object.keys(state.cards.cards).length > 0);

    useEffect(() => {
        // don't show an error left from an earlier save
        dispatch(clearApiStatus(Decks.SaveDeck));
    }, [dispatch]);

    const deckListPath = isChimera ? '/decks/chimera' : '/decks';

    const onSave = async (deckToSave) => {
        setSaving(true);
        const response = await dispatch(saveDeck(deckToSave));
        setSaving(false);
        if (response) {
            navigate(deckListPath);
        }
    };

    if (!cardsLoaded) {
        // the editor reads the deck's text from the card data when it starts
        return <div>Loading cards...</div>;
    }

    return (
        <div className='full-height'>
            <ApiStatus
                state={saveStatus}
                onClose={() => dispatch(clearApiStatus(Decks.SaveDeck))}
            />
            <DeckEditor
                deck={deck}
                isChimera={isChimera}
                saving={saving}
                onSave={onSave}
                onCancel={() => navigate(deckListPath)}
            />
        </div>
    );
}

DeckEditorPage.displayName = 'DeckEditorPage';

export default DeckEditorPage;
