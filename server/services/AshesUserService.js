const escapeRegex = require('../util.js').escapeRegex;
const logger = require('../log.js');
const { mainDb, toObjectId } = require('./db');
const crypto = require('crypto');
const EventEmitter = require('events');
const User = require('../models/User.js');
const { EloCalculator } = require('../EloCalculator.js');

class UserService extends EventEmitter {
    constructor(configService) {
        super();
        this.configService = configService;
        const db = mainDb(configService);

        this.users = db.collection('users');
        this.refreshTokens = db.collection('refresh_tokens');
        this.roles = db.collection('roles');
        this.blockList = db.collection('block_list');
    }

    async getAllUsers() {
        return this.users
            .find()
            .toArray()
            .catch((err) => {
                logger.error('Error fetching all users', err);
                throw new Error('Error occured fetching all users');
            });
    }
    async getUserByUsername(username) {
        logger.debug('getting user %s', username);
        return this.users
            .find({
                username: {
                    $regex: new RegExp('^' + escapeRegex(username.toLowerCase()) + '$', 'i')
                }
            })
            .toArray()
            .then((users) => {
                return users[0];
            })
            .catch((err) => {
                logger.error('Error fetching users', err);

                throw new Error('Error occured fetching users');
            });
    }

    // fetch user by username / email address
    async getFullUserByUsername(username) {
        let user = await this.getUserByUsername(username);
        if (!user) {
            user = await this.getUserByEmail(username);
        }

        if (user) {
            user.tokens = await this.getRefreshTokens(user._id.toString());
            user.blockList = await this.getBlocklist(user._id.toString());
            return new User(user);
        } else return;
    }

    async doesUserExist(username) {
        const usr = await this.getUserByUsername(username);
        return !!usr;
    }

    async getUserByEmail(email) {
        return this.users
            .find({
                email: { $regex: new RegExp('^' + escapeRegex(email.toLowerCase()) + '$', 'i') }
            })
            .toArray()
            .then((users) => {
                return users[0];
            })
            .catch((err) => {
                logger.error('Error fetching users', err);

                throw new Error('Error occured fetching users');
            });
    }

    async doesEmailExist(email) {
        const usr = await this.getUserByEmail(email);
        return !!usr;
    }

    async getRefreshTokens(userId) {
        return await this.refreshTokens
            .find({ userId: userId })
            .toArray()
            .then((tokens) => {
                if (tokens) {
                    return tokens;
                } else {
                    return [];
                }
            })
            .catch((err) => {
                logger.error('Failed to lookup tokens for user', err);
            });
    }

    async getBlocklist(userId) {
        return await this.blockList
            .find({ userId: userId })
            .toArray()
            .then((entries) => {
                if (entries) {
                    return entries.map((e) => e.entry);
                } else {
                    return [];
                }
            })
            .catch((err) => {
                logger.error('Failed to lookup blocklist for user', err);
            });
    }

    /**
     * @returns {Promise<User|null>} null when there is no user with that id, for example a token
     * made by another server (a phone app that logged in to ashteki.com, then used locally)
     */
    async getUserById(id) {
        let user = await this.users.findOne({ _id: toObjectId(id) });
        if (!user) {
            return null;
        }

        user.tokens = await this.getRefreshTokens(id);
        user.blockList = await this.getBlocklist(id);

        return new User(user);
    }

    async addUser(user) {
        return this.users
            .insertOne(user)
            .then(() => {
                return user;
            })
            .catch((err) => {
                logger.error('Error adding user', err, user);

                throw new Error('Error occured adding user');
            });
    }

    async update(user) {
        var toSet = {
            email: user.email,
            settings: user.settings,
            promptedActionWindows: user.promptedActionWindows,
            permissions: user.permissions,
            patreon: user.patreon,
            altArts: user.altArts,
            disabled: user.disabled
        };

        if (user.password && user.password !== '') {
            toSet.password = user.password;
        }
        if (user.faveColor) {
            toSet.faveColor = user.faveColor;
        }

        return this.users.updateOne({ username: user.username }, { $set: toSet }).catch((err) => {
            logger.error('Error setting user details', err);

            throw new Error('Error setting user details');
        });
    }

    async recordRankedResult(players, winner, gameDate) {
        if (players.length < 2) {
            return;
        }

        for (const player of players) {
            player.user = await this.getUserByUsername(player.name);
            if (!player.user) {
                logger.error('cannot find user: ', player.name);
                return;
            }
            logger.info(`player elo: ${player.name}, old: ${player.user.eloRating}`);
        }

        const eloCalculator = new EloCalculator();
        eloCalculator.calculateExpectedResults(players);
        eloCalculator.calculateNewResults(players, winner);

        // save user elo
        for (const player of players) {
            logger.info(`player elo: ${player.name}, new: ${player.user.eloRating}`);

            await this.updateUserRank(player.user, gameDate);
        }
    }

    async updateUserRank(user, date) {
        user.lastRankedGame = date || new Date();
        var toSet = {
            eloRating: user.eloRating,
            lastRankedGame: user.lastRankedGame
        };
        try {
            this.users.updateOne({ username: user.username }, { $set: toSet });
        } catch (error) {
            logger.error('Error updating user Elo', error);
            throw new Error('Error updating user Elo');
        }
    }

    async addBlocklistEntry(user, entry) {
        try {
            this.blockList.insertOne({ userId: user.id, entry: entry });
        } catch (err) {
            logger.warn('Failed to add blocklist entry', err);

            throw new Error('Error adding blocklist entry');
        }
    }

    async deleteBlocklistEntry(user, entry) {
        try {
            this.blockList.deleteMany({ userId: user.id, entry: entry });
        } catch (err) {
            logger.warn('Failed to remove blocklist entry', err);

            throw new Error('Error removing blocklist entry');
        }
    }

    // not called except to setup event
    async updateBlockList(user) {
        this.users
            .updateOne(
                { username: user.username },
                {
                    $set: {
                        blockList: user.blockList
                    }
                }
            )
            .catch((err) => {
                logger.error('Error setting user details', err);

                throw new Error('Error setting user details');
            });

        this.emit('onBlocklistChanged', user);
    }

    async setResetToken(user, token, tokenExpiration) {
        logger.info('entering: setResetToken');

        return this.users
            .updateOne(
                { username: user.username },
                { $set: { resetToken: token, tokenExpires: tokenExpiration } }
            )
            .catch((err) => {
                logger.error('Error setting reset token: ', err);

                throw new Error('Error setting reset token');
            });
    }

    async setPassword(user, password) {
        logger.info('entering: setPassword');

        return this.users
            .updateOne({ username: user.username }, { $set: { password: password } })
            .catch((err) => {
                logger.error('Error setting password: ', err);

                throw new Error('Error setting password');
            });
    }

    async clearResetToken(user) {
        logger.info('entering: clearResetToken');
        return this.users
            .updateOne(
                { username: user.username },
                { $set: { resetToken: undefined, tokenExpires: undefined } }
            )
            .catch((err) => {
                logger.error('Error clearing reset token:', err);

                throw new Error('Error clearing reset token');
            });
    }

    async clearUserSessions(username) {
        logger.info('entering: clearUserSessions');
        let user = await this.getFullUserByUsername(username);

        if (!user) {
            throw 'User not found';
        }

        try {
            this.refreshTokens.deleteMany({ userId: user.id });
        } catch (err) {
            logger.error('Failed to clear user sessions', err);
        }
    }

    async addRefreshToken(user, token, ip) {
        logger.info('entering: addRefreshToken');

        let hmac = crypto.createHmac(
            'sha512',
            this.configService.getValueForSection('lobby', 'hmacSecret')
        );

        let tokenId = crypto.randomUUID();

        let encodedToken = hmac.update(`REFRESH ${user.username} ${tokenId}`).digest('hex');

        const expiryDate = new Date();
        expiryDate.setMonth(expiryDate.getMonth() + 1);
        let toAdd = {
            userId: user.id,
            token: encodedToken,
            tokenId: tokenId,
            expiry: expiryDate,
            ip: ip,
            lastUsed: new Date()
        };

        await this.refreshTokens.insertOne(toAdd);

        return toAdd;
    }

    verifyRefreshToken(username, refreshToken) {
        let hmac = crypto.createHmac(
            'sha512',
            this.configService.getValueForSection('lobby', 'hmacSecret')
        );
        let encodedToken = hmac.update(`REFRESH ${username} ${refreshToken.tokenId}`).digest('hex');

        if (encodedToken !== refreshToken.token) {
            return false;
        }

        if (refreshToken.expiry < Date.now()) {
            return false;
        }

        return true;
    }

    async updateRefreshTokenUsage(tokenId, ip) {
        const toSet = {
            ip: ip,
            lastUsed: new Date()
        };
        this.refreshTokens.updateOne({ tokenId: tokenId }, { $set: toSet }).catch((err) => {
            logger.error('Error saving token usage: ', err);
            throw new Error('Error saving token usage');
        });
    }

    async removeRefreshToken(userId, tokenId) {
        try {
            this.refreshTokens.deleteMany({ tokenId: tokenId, userId: userId });
        } catch (err) {
            logger.error('Failed to remove refresh token');
        }
    }

    async cleanupRefreshTokens() {
        this.refreshTokens.deleteMany({ expiry: { $lte: new Date() } });
    }

    async setSupporterStatus(user, isSupporter) {
        logger.info(
            'entering: setSupporterStatus username:%s isSupporter:%s',
            user.username,
            isSupporter
        );

        // Older accounts have permissions: null, and Mongo can't $set a field inside null,
        // so give them an empty permissions object first.
        return this.users
            .updateOne(
                { username: user.username, permissions: { $type: 'null' } },
                { $set: { permissions: {} } }
            )
            .then(() =>
                this.users.updateOne(
                    { username: user.username },
                    { $set: { 'permissions.isSupporter': isSupporter } }
                )
            )
            .catch((err) => {
                logger.error('Error setting patreon supporter status: ', err);

                throw new Error('Error setting patreon supporter status');
            });
    }

    async incrementGameCount(username, ranked) {
        const rankInc = ranked ? 1 : 0;
        return this.users
            .updateOne(
                { username: username },
                { $inc: { gamesPlayed: 1, rankedGamesPlayed: rankInc } }
            )
            .catch((err) => {
                logger.error('Error incrementing game count: ', err);

                throw new Error('Error incrementing game count');
            });
    }
}

module.exports = UserService;
