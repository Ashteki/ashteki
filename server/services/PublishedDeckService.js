const SharedDeckService = require('./SharedDeckService.js');

// SharedDeckService's ids are UUIDs, while a stored deck's id is an ObjectId
const shareIdFormat = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Who uses published decks (docs/published-decks.md), and so who may still see and play one that
 * its owner has withdrawn. A player uses a snapshot by copying it to their decks, playing it
 * or liking it.
 */
class PublishedDeckService {
    constructor(sharedDeckService, deckService, gameService, likeService) {
        this.sharedDeckService = sharedDeckService;
        this.deckService = deckService;
        this.gameService = gameService;
        this.likeService = likeService;
    }

    static isShareId(id) {
        return typeof id === 'string' && shareIdFormat.test(id);
    }

    // The names of the deck's cards that aren't released (or are restricted by hand)
    static restrictedNames(deck, cards) {
        const entries = [
            ...(deck.phoenixborn || []),
            ...(deck.cards || []),
            ...(deck.conjurations || []),
            ...(deck.ultimate || []),
            ...(deck.behaviour || [])
        ];

        return entries
            .map((entry) => cards[entry.id])
            .filter((card) => card && card.restricted)
            .map((card) => card.name);
    }

    // Whether the player, or without one anyone other than the owner, uses the snapshot
    async isUsed(share, username) {
        return (
            (await this.deckService.hasCopy(share, username)) ||
            (await this.gameService.hasPlayedShare(share, username)) ||
            (await this.likeService.isLiked(share, username))
        );
    }

    // A withdrawn snapshot is only for its owner and the players who use it
    async canView(share, user) {
        if (!share.withdrawn) {
            return true;
        }

        return (
            !!user &&
            (user.username === share.username || (await this.isUsed(share, user.username)))
        );
    }

    /**
     * The published deck as a deck to play, or null if the user may not play it. Its _id is the
     * shareId, so choosing the deck again for a rematch finds it, and shareId marks its players in
     * the game's record.
     */
    async getPlayable(shareId, user, cards) {
        const share = await this.sharedDeckService.getByShareId(shareId);
        if (
            !share?.published ||
            PublishedDeckService.restrictedNames(share, cards).length > 0 ||
            !(await this.canView(share, user))
        ) {
            return null;
        }

        return { ...SharedDeckService.listOf(share), _id: share.shareId, shareId: share.shareId };
    }

    // The players who copied or played the listed decks, any version of them, as SharedDeckService.rank wants them:
    // copied marks a copier, and a player has their games
    async findUsers(listed) {
        const deckIds = listed.map((share) => share.deckId);
        const versions = await this.sharedDeckService.findVersions(deckIds);
        const deckIdOf = new Map(versions.map((share) => [share.shareId, share.deckId]));
        const [copiers, players] = await Promise.all([
            this.deckService.findCopiers(deckIds),
            this.gameService.findSharePlayers([...deckIdOf.keys()])
        ]);

        return [
            ...copiers.map((copier) => ({ ...copier, copied: true })),
            ...players.map(({ shareId, username, latest, games }) => ({
                deckId: deckIdOf.get(shareId),
                username,
                latest,
                games
            }))
        ];
    }
}

module.exports = PublishedDeckService;
