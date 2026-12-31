const { Leagues } = require('../leagueGames');
const logger = require('../log.js');
const { DiscordLinkError } = require('./DiscordLinkService');

const refuse = (message) => {
    throw new DiscordLinkError(message);
};

// so that a name is shown as it is in a Discord message
const plain = (name) => String(name).replace(/[^\p{L}\p{N}\s]/gu, '\\$&');

/**
 * Who is in a league: whoever has its role in the Ashes Discord, which is all there is to it. The
 * site keeps no list of its own, so joining and leaving here is the same as with the bot's commands.
 */
class LeagueMemberService {
    /**
     * @param {import('./DiscordLinkService').DiscordLinkService} discordLinks
     * @param {import('./DiscordService')} discord
     * @param {(username: string, pairingId: string) => boolean} isPlayingMatch - whether a user is in
     * a game for a match
     */
    constructor({ eventService, discordLinks, discord, isPlayingMatch = () => false }) {
        this.eventService = eventService;
        this.discordLinks = discordLinks;
        this.discord = discord;
        this.isPlayingMatch = isPlayingMatch;
    }

    isAvailable(tag) {
        return this.discordLinks.isNeededFor(tag);
    }

    checkAvailable(tag) {
        if (!this.isAvailable(tag)) {
            refuse("The leagues can't be joined or left here at the moment.");
        }
    }

    // Asks Discord, or refuses if it doesn't answer
    async ask(question) {
        try {
            return await question();
        } catch (err) {
            logger.error('Could not ask Discord about a league player: %s', err.message);
            refuse("Discord couldn't be reached. Please try again shortly.");
        }
    }

    /**
     * @returns {Promise<{ available: boolean, membership?: string, isIn?: boolean, matches?:
     * object[] }>} membership is as DiscordLinkService.membershipOf gives it, or 'unknown'. matches
     * are those the user still has to play: [{ opponent, pairedAt }]
     */
    async view(tag, user) {
        if (!this.isAvailable(tag)) {
            return { available: false };
        }

        let member;
        try {
            member = await this.discordLinks.memberOf(user.id);
        } catch (err) {
            logger.error('Could not check a league player: %s', err.message);
            return { available: true, membership: 'unknown' };
        }

        const matches = await this.eventService.findMatchesToPlay(tag, user.id);
        return {
            available: true,
            membership: member.membership,
            isIn: !!member.roles?.includes(this.discord.league(tag).roleId),
            matches: matches.map(({ opponent, pairedAt }) => ({
                opponent: opponent.username || opponent.discordName,
                pairedAt
            }))
        };
    }

    /**
     * Gives the user the league's role
     * @returns {Promise<{ discordUrl?: string, discord?: string }>} what they have to do first, if
     * they haven't joined: as TournamentService.register
     */
    async join(tag, user) {
        this.checkAvailable(tag);
        const { membership, discordId } = await this.ask(() => this.discordLinks.memberOf(user.id));
        if (membership === 'unlinked') {
            return { discordUrl: await this.discordLinks.start(user.id, { join: tag }) };
        }

        if (membership !== 'member') {
            return { discord: membership };
        }

        await this.ask(() =>
            this.discord.setRole(discordId, this.discord.league(tag).roleId, true)
        );
        logger.info(`${user.username} joined ${tag}`);
        return {};
    }

    /**
     * Takes the league's role away, so that the user isn't paired again
     * @param {boolean} giveUp - whether they also give up the matches they still have to play.
     * Otherwise those stay open.
     */
    async leave(tag, user, giveUp) {
        this.checkAvailable(tag);
        const { membership, discordId } = await this.ask(() => this.discordLinks.memberOf(user.id));
        if (membership === 'unlinked') {
            refuse('Your Discord account is not linked.');
        }

        const matches = giveUp ? await this.eventService.findMatchesToPlay(tag, user.id) : [];
        if (matches.some(({ id }) => this.isPlayingMatch(user.username, id))) {
            refuse('You are in a game for your match. Finish or leave it first.');
        }

        // someone who has left the server has no role to take away
        if (membership !== 'none') {
            await this.ask(() =>
                this.discord.setRole(discordId, this.discord.league(tag).roleId, false)
            );
        }

        logger.info(`${user.username} left ${tag}`);
        for (const { id, opponent } of matches) {
            // it may have been played meanwhile
            if (await this.eventService.giveUpMatch(id, user.username)) {
                await this.tellOpponent(tag, user, opponent);
            }
        }
    }

    // The match is closed already, so a message that can't be sent doesn't stop anything
    async tellOpponent(tag, user, { discordId, discordName }) {
        const { channelId } = this.discord.league(tag);
        if (!channelId) {
            return;
        }

        const opponent = discordId ? `<@${discordId}>` : plain(discordName);
        const text =
            `${plain(user.username)} has left the ${Leagues[tag].name} and has dropped ` +
            `from their game with ${opponent}, so it won't be played.`;
        try {
            await this.discord.sendMessage(channelId, text, discordId ? [discordId] : []);
        } catch (err) {
            logger.error('Could not tell a league player of a match given up: %s', err.message);
        }
    }
}

module.exports = LeagueMemberService;
