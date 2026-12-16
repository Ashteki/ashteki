import React, { useMemo } from 'react';

import DeckEditorPage from './DeckEditorPage.jsx';
import { newDeck } from '../Components/Decks/deckBuilder.mjs';

export function AddDeckPage({ isChimera = false }) {
    const deck = useMemo(() => newDeck(!!isChimera), [isChimera]);

    return <DeckEditorPage deck={deck} isChimera={!!isChimera} />;
}

AddDeckPage.displayName = 'AddDeck';

export default AddDeckPage;
