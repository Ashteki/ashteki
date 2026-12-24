import { createSlice, original } from '@reduxjs/toolkit';

import { Decks } from '../types/index.js';
import { hydrateDeck } from '../../Components/Decks/deckBuilder.mjs';

// The state key for each precon group in /api/precon-decks
const preconGroups = {
    reborn: 'standaloneDecks',
    aparty: 'adventuringPartyDecks',
    firstadventure: 'firstAdventureDecks',
    pve: 'pveDecks',
    chimera: 'chimeraDecks',
    dualduel: 'dualDuelDecks',
    onecollection: 'oneCollectionDecks',
    ascendancy: 'ascendancyDecks',
    dragonborn: 'dragonbornDecks'
};
const userDeckLists = ['decks', 'myChimeraDecks'];
const deckLists = [...userDeckLists, ...Object.values(preconGroups)];

const hydrateAll = (decks, cardsById) => (decks || []).map((d) => hydrateDeck(d, cardsById));

// The card data, read from the state before this action (plain objects, not Immer drafts)
const cardData = (state) => original(state).cards;

// Changes one of the user's decks wherever it appears: in the deck lists and as the selected deck
function changeDeck(state, deckId, change) {
    for (const list of userDeckLists) {
        const deck = state[list].find((d) => d._id === deckId);
        if (deck) {
            change(deck);
        }
    }

    if (state.selectedDeck?._id === deckId) {
        change(state.selectedDeck);
    }
}

// Card data, the user's decks and the precon decks. Decks are stored hydrated (see
// deckBuilder.mjs), and hydrated again when the card data arrives.
const cardsSlice = createSlice({
    name: 'cards',
    initialState: { cards: {}, decks: [], myChimeraDecks: [] },
    reducers: {},
    extraReducers: (builder) => {
        builder
            .addCase('RECEIVE_CARDS', (state, action) => {
                const cardsById = action.response.cards;
                const before = original(state);
                state.cards = cardsById;
                for (const list of deckLists) {
                    if (before[list]) {
                        state[list] = hydrateAll(before[list], cardsById);
                    }
                }

                if (before.selectedDeck) {
                    state.selectedDeck = hydrateDeck(before.selectedDeck, cardsById);
                }
            })
            .addCase('RECEIVE_ALTS', (state, action) => {
                state.alts = action.response.alts;
            })
            .addCase(Decks.DecksReceived, (state, action) => {
                state.numDecks = action.response.numDecks;
                state.decks = hydrateAll(action.response.decks, cardData(state));
                state.selectedDeck = state.decks[0];
            })
            .addCase('CHIMERA_DECKS_RECEIVED', (state, action) => {
                state.numDecks = action.response.numDecks;
                state.myChimeraDecks = hydrateAll(action.response.decks, cardData(state));
                state.selectedDeck = state.myChimeraDecks[0];
            })
            .addCase('PRECON_DECKS_LOADED', (state, action) => {
                const decks = hydrateAll(action.response.decks, cardData(state));
                for (const [group, list] of Object.entries(preconGroups)) {
                    state[list] = decks.filter((d) => d.groupName === group);
                }
            })
            .addCase('SELECT_DECK', (state, action) => {
                state.selectedDeck = action.deck && hydrateDeck(action.deck, cardData(state));
            })
            .addCase('DECK_DUPLICATED', (state, action) => {
                const deck = hydrateDeck(action.response.deck, cardData(state));
                const list = deck.mode === 'chimera' ? 'myChimeraDecks' : 'decks';
                state[list].unshift(deck);
                state.selectedDeck = deck;
            })
            .addCase(Decks.DeckSaved, (state, action) => {
                // the deck pages load the lists again; until then the saved deck goes to the top
                // of its list and is selected, so the old version isn't shown in the meantime
                if (!action.response.deck) {
                    state.decks = [];
                    state.myChimeraDecks = [];
                    return;
                }

                const deck = hydrateDeck(action.response.deck, cardData(state));
                const list = deck.mode === 'chimera' ? 'myChimeraDecks' : 'decks';
                state[list] = [deck, ...state[list].filter((d) => d._id !== deck._id)];
                state.selectedDeck = deck;
            })
            .addCase(Decks.DeckImported, (state, action) => {
                const deck = hydrateDeck(action.response.deck, cardData(state));
                state.decks.unshift(deck);
                state.selectedDeck = deck;
            })
            .addCase(Decks.DeckLinked, (state, action) => {
                changeDeck(state, action.response.deckId, (deck) => {
                    deck.ashesLiveUuid = action.response.ashesLiveUuid;
                });
            })
            .addCase(Decks.DeckResynced, (state) => {
                // the deck pages watch this to load the decks again
                state.deckReload = !state.deckReload;
            })
            .addCase(Decks.DeckDeleted, (state, action) => {
                const deckId = action.response.deckId;
                const wasChimera = state.myChimeraDecks.some((d) => d._id === deckId);
                for (const list of userDeckLists) {
                    state[list] = state[list].filter((d) => d._id !== deckId);
                }

                state.selectedDeck = wasChimera ? state.myChimeraDecks[0] : state.decks[0];
            })
            .addCase(Decks.DeckFaved, (state, action) => {
                changeDeck(state, action.response.deckId, (deck) => {
                    deck.favourite = action.response.isFave;
                });
            })
            .addCase(Decks.DeckTagsReceived, (state, action) => {
                const { total, untagged, favourites, tags } = action.response;
                state.deckTags = { total, untagged, favourites, tags };
            })
            .addCase(Decks.DeckTagsSet, (state, action) => {
                changeDeck(state, action.response.deckId, (deck) => {
                    deck.tags = action.response.tags;
                });
            });
    }
});

export default cardsSlice.reducer;
