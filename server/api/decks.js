const passport = require('passport');

const ConfigService = require('../services/ConfigService');
const AshesDeckService = require('../services/AshesDeckService.js');
const { wrapAsync } = require('../util.js');
const logger = require('../log.js');
const AshesGameService = require('../services/AshesGameService');
const AshesCardService = require('../services/AshesCardService.js');
const SharedDeckService = require('../services/SharedDeckService.js');
const DeckLikeService = require('../services/DeckLikeService.js');
const PublishedDeckService = require('../services/PublishedDeckService.js');
const configService = new ConfigService();

const publishedSorts = ['popular', 'alltime', 'liked', 'newest'];
const maxPageSize = 50;

const sumCounts = (entries) => (entries || []).reduce((sum, entry) => sum + entry.count, 0);

// For routes that don't need a login but do more for a logged-in user (req.user). A token that has
// expired is still refused, so the client gets a new one.
const optionalLogin = (req, res, next) =>
    req.headers.authorization
        ? passport.authenticate('jwt', { session: false })(req, res, next)
        : next();

const defaultDeckService = new AshesDeckService(configService);
const defaultGameService = new AshesGameService(configService);

// options.deckService, sharedDeckService, cardService, gameService and likeService are for
// tests
module.exports.init = function (server, options = {}) {
    const deckService = options.deckService || defaultDeckService;
    const sharedDeckService = options.sharedDeckService || new SharedDeckService(configService);
    const cardService = options.cardService || new AshesCardService(configService);
    const gameService = options.gameService || defaultGameService;
    const likeService = options.likeService || new DeckLikeService(configService);
    const publishedDecks = new PublishedDeckService(
        sharedDeckService,
        deckService,
        gameService,
        likeService
    );

    // The names of the deck's cards that aren't released (or are restricted by hand)
    async function restrictedCardNames(deck) {
        return PublishedDeckService.restrictedNames(deck, (await cardService.getAllCards()) || {});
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

    // A snapshot as its owner sees it in the share dialog
    const shareSummary = (share) => {
        const summary = { shareId: share.shareId, shared: share.shared };
        for (const field of ['published', 'withdrawn', 'anonymous']) {
            if (share[field]) {
                summary[field] = share[field];
            }
        }

        return summary;
    };

    // A snapshot as everyone sees it: not its deckId, which is enough to play the owner's deck
    const publicShare = (share) => {
        const deck = SharedDeckService.listOf(share);
        Object.assign(deck, { shareId: share.shareId, shared: share.shared });
        if (!share.anonymous) {
            deck.username = share.username;
        }
        if (share.published) {
            deck.published = share.published;
        }
        if (share.withdrawn) {
            deck.withdrawn = share.withdrawn;
        }
        if (sharedDeckService.isPinned(share)) {
            deck.pinnedUntil = share.pinnedUntil;
        }
        if (share.copiedFrom?.username) {
            deck.basedOn = share.copiedFrom.username;
        }

        return deck;
    };

    // The user's own snapshot, or else sends the error response and returns undefined
    async function getOwnShare(req, res) {
        const share = await sharedDeckService.getByShareId(req.params.shareId);

        if (!share) {
            res.status(404).send({ success: false, message: 'No such shared deck' });
            return;
        }

        if (share.username !== req.user.username) {
            res.status(401).send({ success: false, message: 'Unauthorized' });
            return;
        }

        return share;
    }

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
        optionalLogin,
        wrapAsync(async function (req, res) {
            const notFound = () =>
                res.status(404).send({ success: false, message: 'No such shared deck' });
            if (typeof req.params.shareId !== 'string') {
                return notFound();
            }

            const share = await sharedDeckService.getByShareId(req.params.shareId);
            if (
                !share ||
                (await restrictedCardNames(share)).length > 0 ||
                !(await publishedDecks.canView(share, req.user))
            ) {
                return notFound();
            }

            const deck = publicShare(share);
            if (share.published) {
                deck.likes = (await likeService.count([share.deckId])).get(share.deckId) || 0;
                // the version of the deck that is listed now, if it isn't this one
                const [listed] = await sharedDeckService.findPublishedByDeckId(share.deckId);
                if (listed && listed.shareId !== share.shareId) {
                    deck.listedShareId = listed.shareId;
                }
            }

            res.send({ success: true, deck: deck });
        })
    );

    // Lists one of the user's snapshots in the published decks
    server.put(
        '/api/shared-decks/:shareId/published',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const share = await getOwnShare(req, res);
            if (!share) {
                return;
            }

            const refuse = (message) => res.send({ success: false, message });
            if (share.mode === 'chimera') {
                return refuse('Chimera decks cannot be published');
            }

            // the full rules are the client's (deckBuilder.mjs); this keeps unfinished decks out
            if (
                sumCounts(share.phoenixborn) !== 1 ||
                sumCounts(share.cards) !== 30 ||
                sumCounts(share.dicepool) !== 10
            ) {
                return refuse('Only a complete deck can be published: 30 cards and 10 dice');
            }

            const restricted = await restrictedCardNames(share);
            if (restricted.length > 0) {
                return refuse(
                    'This deck has cards that are not released yet, so it cannot be published: ' +
                        restricted.join(', ')
                );
            }

            const copiedFrom = await deckService.getCopiedFrom(share.deckId);
            await sharedDeckService.publish(share.shareId, copiedFrom);
            res.send({ success: true, shareId: share.shareId });
        })
    );

    // Takes the user's name off a deck they have withdrawn, wherever it is shown
    server.delete(
        '/api/shared-decks/:shareId/owner',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const share = await getOwnShare(req, res);
            if (!share) {
                return;
            }

            const listed = await sharedDeckService.findPublishedByDeckId(share.deckId);
            if (!share.withdrawn || listed.length > 0) {
                return res.send({ success: false, message: 'Withdraw the deck first' });
            }

            await sharedDeckService.hideOwner(share.deckId);
            await deckService.hideCopiedOwner(share.deckId);
            res.send({ success: true, shareId: share.shareId });
        })
    );

    // The snapshots in order (SharedDeckService.rank), as everyone sees them and with their counts
    async function rankPublished(shares, sort) {
        const [users, likes] = await Promise.all([
            publishedDecks.findUsers(shares),
            likeService.count(shares.map((share) => share.deckId))
        ]);

        return SharedDeckService.rank(shares, users, likes, sort, Date.now()).map(
            ({ share, ...counts }) => ({ ...publicShare(share), ...counts })
        );
    }

    // The published decks, for anyone: no login needed. Each deck's latest published snapshot.
    server.get(
        '/api/published-decks',
        wrapAsync(async function (req, res) {
            const text = (value) => (typeof value === 'string' ? value : '');
            const name = text(req.query.name).trim().toLowerCase();
            const pb = text(req.query.pb);
            const sort = publishedSorts.includes(req.query.sort) ? req.query.sort : 'popular';
            const pageSize = Math.min(Math.max(parseInt(req.query.pageSize) || 20, 1), maxPageSize);
            const page = Math.max(parseInt(req.query.page) || 1, 1);

            const cards = (await cardService.getAllCards()) || {};
            const listed = (await sharedDeckService.findListed()).filter(
                (share) =>
                    (!pb || share.phoenixborn[0].id === pb) &&
                    (!name || share.name?.toLowerCase().includes(name)) &&
                    PublishedDeckService.restrictedNames(share, cards).length === 0
            );
            const ranked = await rankPublished(listed, sort);

            res.send({
                success: true,
                numDecks: ranked.length,
                decks: ranked.slice((page - 1) * pageSize, page * pageSize)
            });
        })
    );

    // The published deck on the home screen, for anyone: the pinned one, or else the most popular.
    // There is no deck in the response if none is published.
    server.get(
        '/api/trending-deck',
        wrapAsync(async function (req, res) {
            const cards = (await cardService.getAllCards()) || {};
            const isReleased = (share) =>
                PublishedDeckService.restrictedNames(share, cards).length === 0;
            const pinned = await sharedDeckService.findPinned();
            const shares =
                pinned && isReleased(pinned)
                    ? [pinned]
                    : (await sharedDeckService.findListed()).filter(isReleased);
            const [deck] = await rankPublished(shares, 'popular');

            res.send({ success: true, deck });
        })
    );

    // Finds the snapshot for the pin routes, or else sends the error response
    async function getPinnable(req, res) {
        if (!req.user.permissions || !req.user.permissions.canVerifyDecks) {
            res.status(403).send({ success: false, message: 'Forbidden' });
            return;
        }

        const share = await sharedDeckService.getByShareId(req.params.shareId);
        if (!share?.published || share.withdrawn) {
            res.status(404).send({ success: false, message: 'No such published deck' });
            return;
        }

        return share;
    }

    // Puts a published deck on the home screen for a week: for deck managers
    server.put(
        '/api/published-decks/:shareId/pin',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const share = await getPinnable(req, res);
            if (!share) {
                return;
            }

            const pinnedUntil = await sharedDeckService.pin(share.shareId);
            logger.info(
                `${req.user.username} pinned the published deck ${share.name} of ${share.username}`
            );
            res.send({ success: true, shareId: share.shareId, pinnedUntil });
        })
    );

    // Takes it off again before the week is up
    server.delete(
        '/api/published-decks/:shareId/pin',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const share = await getPinnable(req, res);
            if (!share) {
                return;
            }

            await sharedDeckService.unpin(share.shareId);
            logger.info(
                `${req.user.username} unpinned the published deck ${share.name} of ${share.username}`
            );
            res.send({ success: true, shareId: share.shareId });
        })
    );

    // Finds the snapshot for the like routes, or else sends the error response
    async function getLikeable(req, res) {
        const share = await sharedDeckService.getByShareId(req.params.shareId);
        if (!share || !(await publishedDecks.canView(share, req.user))) {
            res.status(404).send({ success: false, message: 'No such shared deck' });
            return;
        }

        return share;
    }

    // What the like button shows. A user who takes back a like can lose sight of a withdrawn deck.
    async function likeState(share, user) {
        const isOther = !!share.published && share.username !== user.username;
        return {
            success: true,
            canLike: isOther && (await publishedDecks.canView(share, user)),
            liked: await likeService.isLiked(share, user.username),
            likes: (await likeService.count([share.deckId])).get(share.deckId) || 0
        };
    }

    server.get(
        '/api/shared-decks/:shareId/like',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const share = await getLikeable(req, res);
            if (share) {
                res.send(await likeState(share, req.user));
            }
        })
    );

    // Likes a published deck. A like for another version of it moves to this one.
    server.put(
        '/api/shared-decks/:shareId/like',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const share = await getLikeable(req, res);
            if (!share) {
                return;
            }

            if (!share.published || share.username === req.user.username) {
                return res.send({
                    success: false,
                    message: "Only other players' published decks can be liked"
                });
            }

            await likeService.like(share, req.user.username);
            res.send(await likeState(share, req.user));
        })
    );

    server.delete(
        '/api/shared-decks/:shareId/like',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const share = await getLikeable(req, res);
            if (!share) {
                return;
            }

            await likeService.unlike(share, req.user.username);
            res.send(await likeState(share, req.user));
        })
    );

    // The decks the user likes, latest like first, in the version they liked and withdrawn or not
    server.get(
        '/api/liked-decks',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const liked = await likeService.findByUserName(req.user.username);
            const deckIds = liked.map((like) => like.deckId);
            const [shares, listed, likes, cards] = await Promise.all([
                sharedDeckService.findByShareIds(liked.map((like) => like.shareId)),
                sharedDeckService.findListed(),
                likeService.count(deckIds),
                cardService.getAllCards()
            ]);
            const shareOf = new Map(shares.map((share) => [share.shareId, share]));
            const listedOf = new Map(listed.map((share) => [share.deckId, share.shareId]));

            const decks = liked
                .map((like) => shareOf.get(like.shareId))
                .filter(
                    (share) =>
                        share &&
                        PublishedDeckService.restrictedNames(share, cards || {}).length === 0
                )
                .map((share) => {
                    const deck = { ...publicShare(share), likes: likes.get(share.deckId) || 0 };
                    const listedShareId = listedOf.get(share.deckId);
                    if (listedShareId && listedShareId !== share.shareId) {
                        deck.listedShareId = listedShareId;
                    }

                    return deck;
                });
            res.send({ success: true, decks });
        })
    );

    // Removes a published deck for everyone, every version of it: for deck managers
    server.delete(
        '/api/published-decks/:shareId',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            if (!req.user.permissions || !req.user.permissions.canVerifyDecks) {
                return res.status(403).send({ success: false, message: 'Forbidden' });
            }

            const share = await sharedDeckService.getByShareId(req.params.shareId);
            if (!share) {
                return res.status(404).send({ success: false, message: 'No such shared deck' });
            }

            for (const { shareId } of await sharedDeckService.findByDeckId(share.deckId)) {
                await sharedDeckService.delete(shareId);
            }
            await likeService.deleteByDeckId(share.deckId);

            logger.info(
                `${req.user.username} removed the published deck ${share.name} of ${share.username}`
            );
            res.send({ success: true, shareId: share.shareId });
        })
    );

    // Stops sharing a snapshot: its link no longer works. A published one that other players
    // use is withdrawn instead, so they can still see it. Stopping the listed one does the same
    // to the deck's older published snapshots, or one of those would be listed in its place.
    server.delete(
        '/api/shared-decks/:shareId',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const share = await getOwnShare(req, res);
            if (!share) {
                return;
            }

            let removing = [share];
            if (share.published && !share.withdrawn) {
                const listed = await sharedDeckService.findPublishedByDeckId(share.deckId);
                if (listed[0]?.shareId === share.shareId) {
                    removing = listed;
                }
            }

            const response = { success: true, deckId: share.deckId, shareId: share.shareId };
            for (const old of removing) {
                if (old.published && (await publishedDecks.isUsed(old))) {
                    if (!old.withdrawn) {
                        await sharedDeckService.withdraw(old.shareId);
                    }
                    response.withdrawn = true;
                } else {
                    await sharedDeckService.delete(old.shareId);
                }
            }

            res.send(response);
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
                let share =
                    shareId && typeof shareId === 'string'
                        ? await sharedDeckService.getByShareId(shareId)
                        : null;
                // a copy lets its owner see a withdrawn snapshot, so only those who can see it record one
                if (share && !(await publishedDecks.canView(share, req.user))) {
                    share = null;
                }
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
