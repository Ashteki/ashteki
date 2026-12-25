const passport = require('passport');

const ConfigService = require('../services/ConfigService');
const AshesDeckService = require('../services/AshesDeckService.js');
const { wrapAsync } = require('../util.js');
const logger = require('../log.js');
const AshesGameService = require('../services/AshesGameService');
const AshesCardService = require('../services/AshesCardService.js');
const SharedDeckService = require('../services/SharedDeckService.js');
const configService = new ConfigService();

const defaultDeckService = new AshesDeckService(configService);
const gameService = new AshesGameService(configService);

// options.deckService, options.sharedDeckService and options.cardService are for tests
module.exports.init = function (server, options = {}) {
    const deckService = options.deckService || defaultDeckService;
    const sharedDeckService = options.sharedDeckService || new SharedDeckService(configService);
    const cardService = options.cardService || new AshesCardService(configService);

    // The names of the deck's cards that aren't released (or are restricted by hand)
    async function restrictedCardNames(deck) {
        const cards = (await cardService.getAllCards()) || {};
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

    // The user's own deck, or else sends the error response and returns undefined
    async function getOwnDeck(req, res) {
        const deck = await deckService.getById(req.params.id);

        if (!deck) {
            res.status(404).send({ success: false, message: 'No such deck' });
            return;
        }

        if (deck.username !== req.user.username) {
            res.status(401).send({ success: false, message: 'Unauthorized' });
            return;
        }

        return deck;
    }

    const shareSummary = (share) => ({ shareId: share.shareId, shared: share.shared });

    // Shares a snapshot of one of the user's decks, or gives the latest one if the deck is the same
    server.post(
        '/api/decks/:id/share',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const deck = await getOwnDeck(req, res);
            if (!deck) {
                return;
            }

            const restricted = await restrictedCardNames(deck);
            if (restricted.length > 0) {
                return res.send({
                    success: false,
                    message:
                        'This deck has cards that are not released yet, so it cannot be shared: ' +
                        restricted.join(', ')
                });
            }

            const share = await sharedDeckService.share(deck);
            res.send({ success: true, deckId: String(deck._id), share: shareSummary(share) });
        })
    );

    // The snapshots shared from one of the user's decks, newest first
    server.get(
        '/api/decks/:id/shares',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const deck = await getOwnDeck(req, res);
            if (!deck) {
                return;
            }

            const shares = await sharedDeckService.findByDeckId(deck._id);
            res.send({ success: true, deckId: String(deck._id), shares: shares.map(shareSummary) });
        })
    );

    // A shared deck, for anyone with the link: no login needed
    server.get(
        '/api/shared-decks/:shareId',
        wrapAsync(async function (req, res) {
            const notFound = () =>
                res.status(404).send({ success: false, message: 'No such shared deck' });
            if (typeof req.params.shareId !== 'string') {
                return notFound();
            }

            const share = await sharedDeckService.getByShareId(req.params.shareId);
            if (!share || (await restrictedCardNames(share)).length > 0) {
                return notFound();
            }

            const deck = SharedDeckService.listOf(share);
            Object.assign(deck, {
                shareId: share.shareId,
                username: share.username,
                shared: share.shared
            });
            res.send({ success: true, deck: deck });
        })
    );

    // Stops sharing a snapshot: its link no longer works
    server.delete(
        '/api/shared-decks/:shareId',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const share = await sharedDeckService.getByShareId(req.params.shareId);

            if (!share) {
                return res.status(404).send({ success: false, message: 'No such shared deck' });
            }

            if (share.username !== req.user.username) {
                return res.status(401).send({ success: false, message: 'Unauthorized' });
            }

            await sharedDeckService.delete(share.shareId);
            res.send({ success: true, deckId: share.deckId, shareId: share.shareId });
        })
    );

    server.get(
        '/api/standalone-decks',
        wrapAsync(async function (req, res) {
            let decks;

            try {
                decks = await deckService.getPreconDecks();
            } catch (err) {
                logger.error('Failed to get precon decks', err);

                throw new Error('Failed to get precon decks');
            }

            res.send({ success: true, decks: decks });
        })
    );

    server.get(
        '/api/pve-decks',
        wrapAsync(async function (req, res) {
            let decks;

            try {
                decks = await deckService.getPreconDecks(6);
            } catch (err) {
                logger.error('Failed to get pve precon decks', err);

                throw new Error('Failed to get pve precon decks');
            }

            res.send({ success: true, decks: decks });
        })
    );

    server.get(
        '/api/chimera-decks',
        wrapAsync(async function (req, res) {
            let decks;

            try {
                decks = await deckService.getPreconDecks(5);
            } catch (err) {
                logger.error('Failed to get chimera precon decks', err);

                throw new Error('Failed to get chimera precon decks');
            }

            res.send({ success: true, decks: decks });
        })
    );

    server.get(
        '/api/dualduel-decks',
        wrapAsync(async function (req, res) {
            let decks;

            try {
                decks = await deckService.getPreconDecks(8);
            } catch (err) {
                logger.error('Failed to get dual duel decks', err);

                throw new Error('Failed to get dual duel decks');
            }

            res.send({ success: true, decks: decks });
        })
    );

    server.get(
        '/api/adventuringparty-decks',
        wrapAsync(async function (req, res) {
            let decks;

            try {
                decks = await deckService.getPreconDecks(2);
            } catch (err) {
                logger.error('Failed to get precon 2 decks', err);

                throw new Error('Failed to get precon 2 decks');
            }

            res.send({ success: true, decks: decks });
        })
    );

    server.get(
        '/api/firstadventure-decks',
        wrapAsync(async function (req, res) {
            let decks;

            try {
                decks = await deckService.getPreconDecks(4);
            } catch (err) {
                logger.error('Failed to get precon 4 decks', err);

                throw new Error('Failed to get precon 4 decks');
            }

            res.send({ success: true, decks: decks });
        })
    );

    server.get(
        '/api/onecollection-decks',
        wrapAsync(async function (req, res) {
            let decks;

            try {
                decks = await deckService.getPreconDecks(10);
            } catch (err) {
                logger.error('Failed to get precon 10 decks', err);

                throw new Error('Failed to get precon 10 decks');
            }

            res.send({ success: true, decks: decks });
        })
    );

    server.get(
        '/api/ascendancy-decks',
        wrapAsync(async function (req, res) {
            let decks;

            try {
                decks = await deckService.getPreconDecks(11);
            } catch (err) {
                logger.error('Failed to get precon 11 decks', err);

                throw new Error('Failed to get precon 11 decks');
            }

            res.send({ success: true, decks: decks });
        })
    );

    // How many of the user's decks have each tag, for the deck list's tag buttons
    server.get(
        '/api/decks/tags',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const counts = await deckService.getTagCounts(req.user.username);

            res.send({ success: true, ...counts });
        })
    );

    // Replaces one of the user's deck's tags
    server.put(
        '/api/decks/:id/tags',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const deck = await deckService.getById(req.params.id);

            if (!deck) {
                return res.status(404).send({ message: 'No such deck' });
            }

            if (deck.username !== req.user.username) {
                return res.status(401).send({ message: 'Unauthorized' });
            }

            const tags = AshesDeckService.normalizeTags(req.body.tags);
            await deckService.setTags(req.params.id, tags);

            res.send({ success: true, deckId: deck._id, tags });
        })
    );

    server.get(
        '/api/decks/:id',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            if (!req.params.id || req.params.id === '') {
                return res.status(404).send({ message: 'No such deck' });
            }

            let deck = await deckService.getById(req.params.id);

            if (!deck) {
                return res.status(404).send({ message: 'No such deck' });
            }

            if (deck.username !== req.user.username) {
                return res.status(401).send({ message: 'Unauthorized' });
            }

            res.send({ success: true, deck: deck });
        })
    );

    server.get(
        '/api/precon-decks',
        wrapAsync(async function (req, res) {
            let decks;

            try {
                decks = await deckService.getAllPreconDecks();
            } catch (err) {
                logger.error('Failed to get all precon decks', err);

                throw new Error('Failed to get all precon decks');
            }

            res.send({ success: true, decks: decks });
        })
    );

    server.get(
        '/api/decks',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            let numDecks = await deckService.getNumDecksForUser(req.user.username, req.query);
            let decks = [];

            if (numDecks > 0) {
                const rawDecks = await deckService.findByUserName(req.user.username, req.query);
                decks = rawDecks.map((deck) => {
                    deck.played = 0;
                    deck.wins = 0;
                    deck.winRate = 0;
                    deck.pb = deck.phoenixborn[0].id;
                    return deck;
                });

                await gameService
                    .findByUserName(req.user.username, {})
                    .then((games) => {
                        games.forEach((game) => {
                            const player = game.players.find((p) => p.name === req.user.username);
                            if (player && player.deckid) {
                                const deck = decks.find((d) => d._id.toString() === player.deckid);
                                if (deck) {
                                    deck.played++;
                                    if (game.winner === req.user.username) {
                                        deck.wins++;
                                    }
                                    deck.winRate = Math.round((deck.wins / deck.played) * 100);
                                }
                            }
                        });
                    })
                    .catch((error) => {
                        console.log(error);
                    });

                const limit = req.query.pageSize * 1 || 100;
                let skip = limit * (req.query.page - 1) || 0;
                if (skip > numDecks) {
                    skip = 0;
                }

                decks = decks
                    .sort((a, b) => {
                        const sort = req.query.sort;
                        const dirMultiplier = req.query.sortDir === 'desc' ? -1 : 1;

                        switch (sort) {
                            case 'name':
                                return (
                                    dirMultiplier *
                                    (a[sort].toLowerCase() < b[sort].toLowerCase() ? -1 : 1)
                                );
                            case 'winRate':
                                return dirMultiplier * getWinrateOrder(a, b);
                            default:
                                return dirMultiplier * (a[sort] < b[sort] ? -1 : 1);
                        }
                    })
                    .slice(skip, skip + limit);
            }

            res.send({ success: true, numDecks: numDecks, decks: decks });
        })
    );

    server.get(
        '/api/decks/chimera',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            let numDecks = await deckService.getNumDecksForUser(req.user.username, req.query, true);
            let decks = [];

            if (numDecks > 0) {
                const rawDecks = await deckService.findByUserName(
                    req.user.username,
                    req.query,
                    true,
                    true
                );
                decks = rawDecks.map((deck) => {
                    deck.played = 0;
                    deck.wins = 0;
                    deck.winRate = 0;
                    deck.pb = deck.phoenixborn[0].id;
                    return deck;
                });

                // await gameService
                //     .findByUserName(req.user.username, {})
                //     .then((games) => {
                //         games.forEach((game) => {
                //             const player = game.players.find(p => p.name === req.user.username);
                //             if (player && player.deckid) {
                //                 const deck = decks.find((d) => d._id.toString() === player.deckid);
                //                 if (deck) {
                //                     deck.played++;
                //                     if (game.winner === req.user.username) {
                //                         deck.wins++;
                //                     }
                //                     deck.winRate = Math.round(deck.wins / deck.played * 100);
                //                 }
                //             }
                //         });
                //     })
                //     .catch((error) => {
                //         console.log(error);
                //     });

                const limit = req.query.pageSize * 1 || 100;
                let skip = limit * (req.query.page - 1) || 0;
                if (skip > numDecks) {
                    skip = 0;
                }

                decks = decks
                    .sort((a, b) => {
                        const sort = req.query.sort;
                        const dirMultiplier = req.query.sortDir === 'desc' ? -1 : 1;

                        switch (sort) {
                            case 'name':
                                return (
                                    dirMultiplier *
                                    (a[sort].toLowerCase() < b[sort].toLowerCase() ? -1 : 1)
                                );
                            case 'winRate':
                                return dirMultiplier * getWinrateOrder(a, b);
                            default:
                                return dirMultiplier * (a[sort] < b[sort] ? -1 : 1);
                        }
                    })
                    .slice(skip, skip + limit);
            }

            res.send({ success: true, numDecks: numDecks, decks: decks });
        })
    );

    server.put(
        '/api/decks/chimera/:id',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            if (!req.user) {
                return res.status(401).send({ message: 'Unauthorized' });
            }

            let deck = await deckService.getChimeraDeckById(req.params.id);

            if (!deck) {
                return res.status(404).send({ message: 'No such chimeradeck' });
            }

            if (deck.username !== req.user.username) {
                return res.status(401).send({ message: 'Unauthorized' });
            }

            let data = Object.assign({ id: req.params.id }, req.body);

            await deckService.update(data);

            res.send({ success: true, message: 'Saved' });
        })
    );

    server.post(
        '/api/decks',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            if (!req.user) {
                return res.status(401).send({ message: 'Unauthorized' });
            }

            if (!req.body.uuid) {
                let deck = Object.assign(req.body, { username: req.user.username });
                // a copy of a shared deck names its snapshot; where that came from is looked up
                // here, not taken from the request
                const shareId = req.body.shareId;
                const share =
                    shareId && typeof shareId === 'string'
                        ? await sharedDeckService.getByShareId(shareId)
                        : null;
                const result = await deckService.create(deck, share);
                res.send({ success: true, deck: result });
            } else {
                // this is an import/update request
                let deck = Object.assign(
                    {},
                    {
                        id: req.body.deckId,
                        uuid: req.body.uuid,
                        username: req.user.username,
                        ashesDb: req.body.ashesDb
                    }
                );
                let savedDeck;

                try {
                    savedDeck = await deckService.import(req.user, deck, req.body.resync);
                } catch (error) {
                    return res.send({
                        success: false,
                        message: error.message
                    });
                }

                if (!savedDeck) {
                    return res.send({
                        success: false,
                        message:
                            'An error occurred importing your deck.  Please check the Url or try again later.'
                    });
                }

                res.send({ success: true, deck: savedDeck });
            }
        })
    );

    server.post(
        '/api/decks/chimera',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            if (!req.user) {
                return res.status(401).send({ message: 'Unauthorized' });
            }

            if (!req.body.uuid) {
                let deck = Object.assign(req.body, { username: req.user.username });
                const result = await deckService.createChimera(deck);
                res.send({ success: true, deck: result });
            } else {
                // this is an import/update request
                let deck = Object.assign(
                    {},
                    {
                        id: req.body.deckId,
                        uuid: req.body.uuid,
                        username: req.user.username,
                        ashesDb: req.body.ashesDb
                    }
                );
                let savedDeck;

                try {
                    savedDeck = await deckService.import(req.user, deck, req.body.resync);
                } catch (error) {
                    return res.send({
                        success: false,
                        message: error.message
                    });
                }

                if (!savedDeck) {
                    return res.send({
                        success: false,
                        message:
                            'An error occurred importing your deck.  Please check the Url or try again later.'
                    });
                }

                res.send({ success: true, deck: savedDeck });
            }
        })
    );

    server.put(
        '/api/decks/:id',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            if (!req.user) {
                return res.status(401).send({ message: 'Unauthorized' });
            }

            let deck = await deckService.getById(req.params.id);

            if (!deck) {
                return res.status(404).send({ message: 'No such deck' });
            }

            if (deck.username !== req.user.username) {
                return res.status(401).send({ message: 'Unauthorized' });
            }

            let data = Object.assign({ id: req.params.id }, req.body);

            await deckService.update(data);
            const saved = await deckService.getById(req.params.id);

            res.send({ success: true, message: 'Saved', deck: saved });
        })
    );

    server.patch(
        '/api/decks/:id',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            if (!req.user) {
                return res.status(401).send({ message: 'Unauthorized' });
            }

            let deck = await deckService.getById(req.params.id);

            if (!deck) {
                return res.status(404).send({ message: 'No such deck' });
            }

            if (deck.username !== req.user.username) {
                return res.status(401).send({ message: 'Unauthorized' });
            }

            // deck.favourite = !deck.favourite;
            deck.favourite = req.body.favourite;
            if (req.body.uuid) {
                deck.ashesLiveUuid = req.body.uuid;
            }
            deckService.update(deck);

            res.send({
                success: true,
                message: 'Patched',
                deckId: deck._id,
                isFave: deck.favourite,
                ashesLiveUuid: deck.ashesLiveUuid
            });
        })
    );

    server.delete(
        '/api/decks/:id',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            let id = req.params.id;

            let deck = await deckService.getById(id);

            if (!deck) {
                return res.status(404).send({ success: false, message: 'No such deck' });
            }

            if (deck.username !== req.user.username) {
                return res.status(401).send({ message: 'Unauthorized' });
            }

            await deckService.delete(id);
            res.send({ success: true, message: 'Deck deleted successfully', deckId: id });
        })
    );
};

function getWinrateOrder(a, b) {
    if (a.winRate < b.winRate) return -1;
    if (a.winRate > b.winRate) return 1;
    if (a.winRate === b.winRate) {
        if (a.played < b.played) return -1;
        else return 1;
    }
}
