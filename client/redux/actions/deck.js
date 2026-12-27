import { Decks } from '../types';

/**
 * @typedef DeckFilter
 * @property {string} name
 * @property {string} value
 */

/**
 * @typedef PagingOptions
 * @property {number} [pageSize] The number of elements in each page
 * @property {number} [page] The page index
 * @property {string} [sort] The sort column
 * @property {string} [sortDir] The sort direction
 * @property {DeckFilter[]} [filter] The filters
 */

/**
 * @param {PagingOptions} options
 */
export function loadDecks(options = {}) {
    return {
        types: [Decks.RequestDecks, Decks.DecksReceived],
        shouldCallAPI: () => true,
        APIParams: { url: '/api/decks', cache: false, data: options }
    };
}

export function loadMyChimeraDecks(options = {}) {
    options.chimera = true;
    return {
        types: ['REQUEST_CHIMERA_DECKS', 'CHIMERA_DECKS_RECEIVED'],
        shouldCallAPI: () => true,
        APIParams: { url: '/api/decks', cache: false, data: options }
    };
}

/**
 * Fetches one of the user's decks. The deck isn't kept in the store: dispatching this resolves
 * to the response, with the deck as `deck`, or to undefined if it can't be loaded.
 */
export function loadDeck(deckId) {
    return {
        types: [Decks.RequestDeck, Decks.DeckReceived],
        APIParams: { url: `/api/decks/${encodeURIComponent(deckId)}`, cache: false }
    };
}

export function selectDeck(deck) {
    return {
        type: 'SELECT_DECK',
        deck: deck
    };
}

export function duplicateDeck(deck) {
    const newDeck = Object.assign({}, deck);
    newDeck._id = null;
    newDeck.name = deck.name + ' (Copy)';
    // a copy of one of the user's decks keeps its tags
    var str = getDeckJson(newDeck, { tags: deck.tags });

    return {
        types: ['DUPLICATE_DECK', 'DECK_DUPLICATED'],
        shouldCallAPI: () => true,
        APIParams: {
            url: '/api/decks/',
            type: 'POST',
            data: str
        }
    };
}

export function deleteDeck(deck) {
    return {
        types: [Decks.DeleteDeck, Decks.DeckDeleted],
        shouldCallAPI: () => true,
        APIParams: {
            url: `/api/decks/${deck._id}`,
            type: 'DELETE'
        }
    };
}

export function setFavourite(deck, value) {
    let data = JSON.stringify({
        favourite: value
    });

    return {
        types: [Decks.FaveDeck, Decks.DeckFaved],
        shouldCallAPI: () => true,
        APIParams: {
            url: `/api/decks/${deck._id}`,
            type: 'PATCH',
            data: data
        }
    };
}

// How many of the user's decks have each tag, for the tag chips
export function loadDeckTags() {
    return {
        types: [Decks.RequestDeckTags, Decks.DeckTagsReceived],
        APIParams: { url: '/api/decks/tags', cache: false }
    };
}

// Replaces one of the user's deck's tags. Resolves to the response, with the saved tags as `tags`.
export function setDeckTags(deck, tags) {
    return {
        types: [Decks.SetDeckTags, Decks.DeckTagsSet],
        APIParams: {
            url: `/api/decks/${encodeURIComponent(deck._id)}/tags`,
            type: 'PUT',
            data: JSON.stringify({ tags })
        }
    };
}

function getDeckJson(deck, extra = {}) {
    const saveDeck = {
        ...extra,
        deckName: deck.name,
        phoenixborn: formatCards(deck.phoenixborn),
        cards: formatCards(deck.cards),
        conjurations: formatCards(deck.conjurations),
        dicepool: deck.dicepool,
        notes: deck.notes,
        mode: deck.mode,
        listClass: deck.listClass
    };
    if (deck.ultimate) {
        saveDeck.ultimate = formatCards(deck.ultimate);
        saveDeck.behaviour = formatCards(deck.behaviour);
    }
    return JSON.stringify(saveDeck);
}

// extra: more fields for the request, e.g. the shareId of the shared deck a new deck is a copy of
export function saveDeck(deck, extra) {
    var str = getDeckJson(deck, extra);

    return {
        types: [Decks.SaveDeck, Decks.DeckSaved],
        shouldCallAPI: () => true,
        APIParams: {
            url: '/api/decks/' + (deck._id || ''),
            type: deck._id ? 'PUT' : 'POST',
            data: str
        }
    };
}

export function linkDeck(deckID, uuid, ashesDb) {
    let data = JSON.stringify({
        uuid: uuid,
        ashesDb: ashesDb,
        deckId: deckID
    });

    return {
        types: [Decks.LinkDeck, Decks.DeckLinked],
        shouldCallAPI: () => true,
        APIParams: {
            url: `/api/decks/${deckID}`,
            type: 'PATCH',
            data: data
        }
    };
}

export function importDeck(deck) {
    let str = JSON.stringify({
        uuid: deck.uuid,
        ashesDb: deck.ashesDb
    });

    return {
        types: [Decks.ImportDeck, Decks.DeckImported],
        shouldCallAPI: () => true,
        APIParams: {
            url: '/api/decks/',
            type: 'POST',
            data: str
        }
    };
}

export function resyncDeck(deck) {
    let str = JSON.stringify({
        deckId: deck._id,
        uuid: deck.ashesLiveUuid,
        ashesDb: deck.ashesDb,
        resync: true
    });

    return {
        types: [Decks.ResyncDeck, Decks.DeckResynced],
        shouldCallAPI: () => true,
        APIParams: {
            url: '/api/decks/',
            type: 'POST',
            data: str
        }
    };
}

function formatCards(cards) {
    return cards.map((card) => {
        return { id: card.id, count: card.count || 1, ff: card.ff };
    });
}

export function loadAllPreconsDecks() {
    return {
        types: ['LOAD_PRECON_DECKS', 'PRECON_DECKS_LOADED'],
        shouldCallAPI: () => true,
        APIParams: {
            url: '/api/precon-decks',
            type: 'GET'
        }
    };
}

// Sharing: a share is a snapshot of the deck's list, shown to anyone with its link. These actions
// aren't kept in the store: dispatching one resolves to the response, or undefined if it failed.

// Shares a snapshot of one of the user's decks (or gets the latest, if the deck hasn't changed)
export function shareDeck(deck) {
    return {
        types: [Decks.ShareDeck, Decks.DeckShared],
        APIParams: { url: `/api/decks/${encodeURIComponent(deck._id)}/share`, type: 'POST' }
    };
}

// The snapshots shared from one of the user's decks, newest first
export function loadDeckShares(deck) {
    return {
        types: [Decks.RequestDeckShares, Decks.DeckSharesReceived],
        APIParams: { url: `/api/decks/${encodeURIComponent(deck._id)}/shares`, cache: false }
    };
}

// Stops sharing a snapshot. The response has withdrawn: true if players who use it keep it.
export function deleteDeckShare(shareId) {
    return {
        types: [Decks.DeleteDeckShare, Decks.DeckShareDeleted],
        APIParams: { url: `/api/shared-decks/${encodeURIComponent(shareId)}`, type: 'DELETE' }
    };
}

// Lists a snapshot in the published decks
export function publishDeckShare(shareId) {
    return {
        types: [Decks.PublishDeck, Decks.DeckPublished],
        APIParams: {
            url: `/api/shared-decks/${encodeURIComponent(shareId)}/published`,
            type: 'PUT'
        }
    };
}

// Takes the user's name off a deck they have withdrawn
export function hideDeckOwner(shareId) {
    return {
        types: [Decks.HideDeckOwner, Decks.DeckOwnerHidden],
        APIParams: {
            url: `/api/shared-decks/${encodeURIComponent(shareId)}/owner`,
            type: 'DELETE'
        }
    };
}

// A page of the published decks. options: { name, pb, sort, page, pageSize }
export function loadPublishedDecks(options) {
    return {
        types: [Decks.RequestPublishedDecks, Decks.PublishedDecksReceived],
        skipAuth: true,
        APIParams: { url: '/api/published-decks', data: options, cache: false }
    };
}

// The published deck for the home screen: the pinned one, or else the most popular
export function loadTrendingDeck() {
    return {
        types: [Decks.RequestTrendingDeck, Decks.TrendingDeckReceived],
        skipAuth: true,
        APIParams: { url: '/api/trending-deck', cache: false }
    };
}

// For deck managers: puts a published deck on the home screen for a week, responding with { pinnedUntil }
export function pinDeck(shareId) {
    return {
        types: [Decks.PinDeck, Decks.DeckPinned],
        APIParams: { url: pinUrl(shareId), type: 'PUT' }
    };
}

export function unpinDeck(shareId) {
    return {
        types: [Decks.UnpinDeck, Decks.DeckUnpinned],
        APIParams: { url: pinUrl(shareId), type: 'DELETE' }
    };
}

function pinUrl(shareId) {
    return `/api/published-decks/${encodeURIComponent(shareId)}/pin`;
}

// The user's like of a published deck. These three respond with { canLike, liked, likes }.
export function loadDeckLike(shareId) {
    return {
        types: [Decks.RequestDeckLike, Decks.DeckLikeReceived],
        APIParams: { url: likeUrl(shareId), cache: false }
    };
}

export function likeDeck(shareId) {
    return {
        types: [Decks.LikeDeck, Decks.DeckLiked],
        APIParams: { url: likeUrl(shareId), type: 'PUT' }
    };
}

export function unlikeDeck(shareId) {
    return {
        types: [Decks.UnlikeDeck, Decks.DeckUnliked],
        APIParams: { url: likeUrl(shareId), type: 'DELETE' }
    };
}

function likeUrl(shareId) {
    return `/api/shared-decks/${encodeURIComponent(shareId)}/like`;
}

// The published decks the user likes
export function loadLikedDecks() {
    return {
        types: [Decks.RequestLikedDecks, Decks.LikedDecksReceived],
        APIParams: { url: '/api/liked-decks', cache: false }
    };
}

// For deck managers: removes a published deck for everyone
export function removePublishedDeck(shareId) {
    return {
        types: [Decks.RemovePublishedDeck, Decks.PublishedDeckRemoved],
        APIParams: {
            url: `/api/published-decks/${encodeURIComponent(shareId)}`,
            type: 'DELETE'
        }
    };
}

// A shared deck, which anyone can see unless it was withdrawn: then only its owner and the players
// who use it can, so it needs asUser
export function loadSharedDeck(shareId, asUser = false) {
    return {
        types: [Decks.RequestSharedDeck, Decks.SharedDeckReceived],
        skipAuth: !asUser,
        APIParams: { url: `/api/shared-decks/${encodeURIComponent(shareId)}`, cache: false }
    };
}

// The address of a shared deck's page
export function sharedDeckUrl(shareId) {
    return `${window.location.origin}/decks/shared?id=${encodeURIComponent(shareId)}`;
}
