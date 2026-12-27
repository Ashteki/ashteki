const { leagueDb } = require('./db');
const { Leagues } = require('../leagueGames');

class LeagueService {
    constructor(configService) {
        this.configService = configService;
    }

    // The league database is opened on first use, so that a lobby without one (a local one, or
    // the tests) still starts: only the league pages then fail
    get pairings() {
        return leagueDb(this.configService).collection('pairings');
    }

    get nameLinks() {
        return leagueDb(this.configService).collection('namelinks');
    }

    async getLatest(tag) {
        return this.pairings
            .findOne(
                { tag: tag },
                {
                    sort: { _id: -1 }
                }
            )
            .catch((err) => {
                console.log('Unable to fetch latest pairings', err);
                throw new Error('Unable to fetch latest pairings ');
            });
    }

    async getPrevious(tag) {
        return this.pairings
            .find(
                { tag: tag },
                {
                    sort: { _id: -1 },
                    limit: 2
                }
            )
            .toArray()
            .catch((err) => {
                console.log('Unable to fetch latest 2 pairings', err);
                throw new Error('Unable to fetch latest 2 pairings ');
            });
    }

    // All of a league's rounds
    getRounds(tag) {
        return this.pairings.find({ tag: tag }).toArray();
    }

    async getNameLinks() {
        return this.nameLinks
            .find(
                {},
                {
                    sort: { discordName: 1 }
                }
            )
            .toArray()
            .catch((err) => {
                console.log('Unable to fetch nameLinks', err);
                throw new Error('Unable to fetch nameLinks ');
            });
    }

    // Adds the Ashteki names of a round's players, where their Discord names are linked to one
    static linkNames(pairings, nameLinks) {
        const linked = (name) => nameLinks.find((link) => link.discordName === name)?.ashtekiName;
        for (const pairing of pairings) {
            pairing.ashtekiP1 = linked(pairing.player1);
            pairing.ashtekiP2 = linked(pairing.player2);
        }
    }

    /**
     * A pairing that can still be played: one in the last two rounds of its league
     * @returns {Promise<{ tag: string, pairing: object }>} with its players' names linked, or null
     */
    async findCurrentPairing(id) {
        if (!id || typeof id !== 'string') {
            return null;
        }

        for (const tag of Object.keys(Leagues)) {
            const rounds = await this.getPrevious(tag);
            const pairing = rounds.flatMap((round) => round.pairings).find((p) => p.id === id);
            if (pairing) {
                LeagueService.linkNames([pairing], await this.getNameLinks());
                return { tag, pairing };
            }
        }

        return null;
    }
}

module.exports = LeagueService;
