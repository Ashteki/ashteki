const crypto = require('crypto');
const { mainDb, toObjectId } = require('./db');
const logger = require('../log.js');

const StateMs = 10 * 60 * 1000;
const DuplicateKey = 11000;

// A link that was refused, with a message for the user
class DiscordLinkError extends Error {}

const refuse = (message) => {
    throw new DiscordLinkError(message);
};
const unknown = ({ name }) => ({ name, membership: 'unknown' });
const takenMessage = 'That Discord account is linked to another Ashteki user.';

/**
 * Links users to their Discord accounts, as `discord: { id, name, linkedAt }` on the user. The id
 * is what counts: the name can change. Discord's tokens aren't kept.
 *
 * Linking goes by way of Discord's page. The `state` sent there comes back with the user, and is
 * kept in `discordLinkStates` until then: it only works for the user who asked for it, once and for
 * a few minutes, so that nobody can link their Discord account to someone else's user.
 */
class DiscordLinkService {
    constructor(configService, discord, db = mainDb(configService)) {
        this.discord = discord;
        this.users = db.collection('users');
        this.states = db.collection('discordLinkStates');
        this.events = db.collection('events');
        this.eventPlayers = db.collection('eventPlayers');
        this.now = () => new Date();
    }

    // The unique index is what keeps an account from being linked twice, so it has to be there first
    async index() {
        if (!this.indexed) {
            await this.users.createIndex({ 'discord.id': 1 }, { unique: true, sparse: true });
            await this.states.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
            this.indexed = true;
        }
    }

    get isAvailable() {
        return this.discord.isConfigured;
    }

    checkConfigured() {
        if (!this.isAvailable) {
            refuse("Discord accounts can't be linked at the moment.");
        }
    }

    async linkOf(userId) {
        const user = await this.users.findOne(
            { _id: toObjectId(userId) },
            { projection: { discord: 1 } }
        );
        return user?.discord;
    }

    /**
     * A user's link, for them to see
     * @returns {Promise<{ available: boolean, name?: string, membership?: string }>} membership as
     * DiscordService.getMember gives it, or 'unknown'
     */
    async view(userId) {
        const available = this.isAvailable;
        const link = await this.linkOf(userId);
        if (!link) {
            return { available };
        }

        try {
            return { available, ...(available ? await this.check(userId, link) : unknown(link)) };
        } catch (err) {
            logger.error('Could not check a Discord membership: %s', err.message);
            return { available, ...unknown(link) };
        }
    }

    // Asks Discord about a linked user, and keeps their name up to date
    async check(userId, link) {
        const { membership, name = link.name } = await this.discord.getMember(link.id);
        if (name !== link.name) {
            await this.users.updateOne(
                { _id: toObjectId(userId), 'discord.id': link.id },
                { $set: { 'discord.name': name } }
            );
        }

        return { name, membership };
    }

    /**
     * Whether a user is in the Ashes server: 'member', 'pending' (they haven't accepted its rules
     * yet), 'none' or 'unlinked'. Throws if Discord gives no clear answer.
     */
    async membershipOf(userId) {
        const link = await this.linkOf(userId);
        return link ? (await this.check(userId, link)).membership : 'unlinked';
    }

    // The Discord names of those of the users who have linked an account, by user id
    async namesOf(userIds) {
        const users = await this.users
            .find(
                { _id: { $in: userIds.map(toObjectId) }, 'discord.id': { $exists: true } },
                { projection: { 'discord.name': 1 } }
            )
            .toArray();
        return new Map(users.map(({ _id, discord }) => [String(_id), discord.name]));
    }

    /**
     * Discord's page, for the user to approve the link
     * @param {string} [register] - the slug of a tournament they are registering for, which finish
     * gives back
     */
    async start(userId, register) {
        this.checkConfigured();
        await this.index();
        const state = crypto.randomBytes(24).toString('hex');
        await this.states.insertOne({
            _id: state,
            userId: String(userId),
            ...(register && { register }),
            expiresAt: new Date(this.now().getTime() + StateMs)
        });

        return this.discord.authorizeUrl(state);
    }

    /**
     * Links the account of the user who has come back from Discord's page
     * @returns {Promise<{ name: string, register?: string }>} their name on Discord, and the
     * tournament that start was given
     */
    async finish(userId, code, state) {
        this.checkConfigured();
        // from the request, so they could be objects, which would be read as a query
        if (typeof code !== 'string' || typeof state !== 'string') {
            refuse("Discord didn't send what is needed to link your account.");
        }

        await this.index();
        const known = await this.states.findOneAndDelete({
            _id: state,
            userId: String(userId),
            expiresAt: { $gt: this.now() }
        });
        if (!known) {
            refuse('That link has expired. Please start again from your profile.');
        }

        let token;
        let account;
        try {
            token = await this.discord.getAccessToken(code);
            account = await this.discord.getUser(token);
        } catch (err) {
            logger.error('Could not link a Discord account: %s', err.message);
            refuse("Discord couldn't confirm your account. Please try again shortly.");
        } finally {
            if (token) {
                await this.discord.revokeToken(token);
            }
        }

        await this.save(userId, account);
        return { name: account.name, ...(known.register && { register: known.register }) };
    }

    async save(userId, { id, name }) {
        const current = await this.linkOf(userId);
        if (current && current.id !== id) {
            await this.checkNotPlaying(userId);
        }

        try {
            await this.users.updateOne(
                { _id: toObjectId(userId) },
                { $set: { discord: { id, name, linkedAt: this.now() } } }
            );
        } catch (err) {
            if (err.code === DuplicateKey) {
                refuse(takenMessage);
            }

            throw err;
        }
    }

    async unlink(userId) {
        await this.checkNotPlaying(userId);
        await this.users.updateOne({ _id: toObjectId(userId) }, { $unset: { discord: '' } });
    }

    // A tournament's organisers reach its players through Discord, so the link stays while they play
    async checkNotPlaying(userId) {
        const entries = await this.eventPlayers
            .find({ userId: String(userId), status: 'registered' }, { projection: { eventId: 1 } })
            .toArray();
        const event = await this.events.findOne({
            _id: { $in: entries.map(({ eventId }) => eventId) },
            kind: 'tournament',
            status: { $in: ['registration', 'running'] }
        });
        if (event) {
            refuse(`You are playing in ${event.name}, so your Discord account has to stay linked.`);
        }
    }
}

module.exports = { DiscordLinkError, DiscordLinkService };
