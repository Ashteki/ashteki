// Who may see restricted cards and precons (unreleased, withdrawn or held back), and who may use
// premium decks. The lock is only in the client; the lobby doesn't check either.

// PatreonStatus.Pledged in types/patreon.js, which the tests can't load
const PLEDGED = 2;

/** Only playtesters see restricted cards and precons. */
export function canSeeRestricted(user) {
    return !!user?.permissions?.playtester;
}

/** The precons this user may see. */
export function visibleDecks(decks, user) {
    return canSeeRestricted(user) ? decks : decks?.filter((deck) => !deck.restricted);
}

/**
 * Whether a premium deck is locked for this user. Supporters can use them all, and playtesters
 * those that are restricted, so that they can test a deck before its release.
 */
export function isPremiumLocked(deck, user) {
    if (!deck.premium || user?.patreon === PLEDGED || user?.permissions?.isSupporter) {
        return false;
    }

    return !(deck.restricted && user?.permissions?.playtester);
}
