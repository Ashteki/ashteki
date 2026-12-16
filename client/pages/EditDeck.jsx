import React from 'react';
import { useSelector } from 'react-redux';

import DeckEditorPage from './DeckEditorPage.jsx';
import AlertPanel from '../Components/Site/AlertPanel.jsx';

// Edits the deck selected in the deck list
function EditDeck() {
    const deck = useSelector((state) => state.cards.selectedDeck);

    if (!deck) {
        return <AlertPanel message='The specified deck was not found' type='error' />;
    }

    return <DeckEditorPage deck={deck} isChimera={deck.mode === 'chimera'} />;
}

EditDeck.displayName = 'EditDeck';

export default EditDeck;
