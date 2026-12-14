const passport = require('passport');

const UserService = require('../services/AshesUserService.js');
const AshesDeckService = require('../services/AshesDeckService.js');
const ConfigService = require('../services/ConfigService.js');
const { wrapAsync } = require('../util.js');
const logger = require('../log.js');

let configService = new ConfigService();

let userService = new UserService(configService);

module.exports.init = function (server, options = {}) {
    // options.deckService is for tests
    const deckService = options.deckService || new AshesDeckService(configService);

    // A user's decks exactly as stored, for looking into deck bug reports.
    // ?name= narrows them to decks whose name contains it.
    server.get(
        '/api/user/:username/decks',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            if (!req.user.permissions || !req.user.permissions.canManageUsers) {
                return res.status(403).send({ success: false, message: 'Forbidden' });
            }

            const name = typeof req.query.name === 'string' ? req.query.name : '';
            const decks = await deckService.findAllByUserName(req.params.username, name);

            res.send({ success: true, numDecks: decks.length, decks: decks });
        })
    );

    server.get(
        '/api/user/:username',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            if (!req.user.permissions || !req.user.permissions.canManageUsers) {
                return res.status(403).send({ success: false, message: 'Forbidden' });
            }

            let user;
            let linkedAccounts;
            let retUser;
            try {
                user = await userService.getFullUserByUsername(req.params.username);

                if (!user) {
                    return res.status(404).send({ message: 'Not found' });
                }

                retUser = user.getFullDetails();

                // linkedAccounts = await userService.getPossiblyLinkedAccounts(user);
            } catch (error) {
                logger.error(error);

                return res.send({
                    success: false,
                    message: 'An error occurred searching the user.  Please try again later.'
                });
            }

            res.send({
                success: true,
                user: retUser,
                linkedAccounts:
                    linkedAccounts &&
                    linkedAccounts
                        // @ts-ignore
                        .map((account) => account.username)
                        .filter((name) => name !== user.username)
            });
        })
    );

    server.put(
        '/api/user/:username',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            if (!req.user.permissions || !req.user.permissions.canManageUsers) {
                return res.status(403).send({ success: false, message: 'Forbidden' });
            }

            if (!req.body.userToChange) {
                return res.send({ success: false, message: 'You must specify the user data' });
            }

            let userToSet = req.body.userToChange;

            userService
                .getUserByUsername(req.params.username)
                .then((user) => {
                    if (!user) {
                        return res.status(404).send({ message: 'Not found' });
                    }

                    user.permissions = userToSet.permissions;
                    user.disabled = userToSet.disabled;
                    user.faveColor = userToSet.faveColor;
                    user.altArts = userToSet.altArts;

                    return userService.update(user);
                })
                .then(() => {
                    res.send({ success: true });
                })
                .catch(() => {
                    return res.send({
                        success: false,
                        message: 'An error occured saving the user'
                    });
                });
        })
    );

    server.post(
        '/api/user/:username/verifyDecks',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            if (!req.user.permissions || !req.user.permissions.canVerifyDecks) {
                return res.status(403).send({ success: false, message: 'Forbidden' });
            }

            let user;
            try {
                user = await userService.getFullUserByUsername(req.params.username);

                if (!user) {
                    return res.status(404).send({ message: 'Not found' });
                }

                // await deckService.verifyDecksForUser(user.id);
            } catch (error) {
                logger.error(error);

                return res.send({
                    success: false,
                    message: 'An error occurred verifying decks.  Please try again later.'
                });
            }

            res.send({ success: true });
        })
    );

    server.get(
        '/api/user/:username/alts/',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            if (
                !(
                    req.user.permissions &&
                    (req.user.permissions.canManageUsers ||
                        req.user.permissions.canManageTournaments)
                )
            ) {
                return res.status(403).send({ success: false, message: 'Forbidden' });
            }

            let user;
            let retUser;
            try {
                user = await userService.getFullUserByUsername(req.params.username);

                if (!user) {
                    return res.status(404).send({ message: 'Not found' });
                }

                retUser = user.getAltDetails();
            } catch (error) {
                logger.error(error);

                return res.send({
                    success: false,
                    message: 'An error occurred searching the user.  Please try again later.'
                });
            }

            res.send({
                success: true,
                user: retUser
            });
        })
    );

    server.patch(
        '/api/user/:username/alts',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            if (
                !req.user ||
                !req.user.permissions ||
                !(req.user.permissions.canManageUsers || req.user.permissions.canManageTournaments)
            ) {
                return res.status(401).send({ message: 'Unauthorized' });
            }

            if (!req.body.userToChange) {
                return res.send({ success: false, message: 'You must specify the user data' });
            }

            let userToSet = req.body.userToChange;

            userService
                .getUserByUsername(req.params.username)
                .then((user) => {
                    if (!user) {
                        return res.status(404).send({ message: 'Not found' });
                    }

                    user.altArts = userToSet.altArts;

                    return userService.update(user);
                })
                .then(() => {
                    res.send({ success: true });
                })
                .catch(() => {
                    return res.send({
                        success: false,
                        message: 'An error occured saving the user alts'
                    });
                });
        })
    );
};
