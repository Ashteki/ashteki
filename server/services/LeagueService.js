const { leagueDb, toObjectId } = require('./db');

// The Discord bot's database, which holds the rounds it pairs and its links between Discord names
// and Ashteki usernames. LeagueSync copies both to the site's own events.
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

    /**
     * A league's rounds that are still to be copied, oldest first: those not known, and those copied
     * without their players' Discord ids that have them now
     * @param {{ id: string, withIds?: boolean }[]} known - the rounds copied
     */
    getRoundsToCopy(tag, known) {
        const idsOf = (rounds) => rounds.map(({ id }) => toObjectId(id));
        return this.pairings
            .find(
                {
                    tag: tag,
                    $or: [
                        { _id: { $nin: idsOf(known) } },
                        {
                            _id: { $nin: idsOf(known.filter(({ withIds }) => withIds)) },
                            'pairings.player1Id': { $exists: true }
                        }
                    ]
                },
                { sort: { _id: 1 } }
            )
            .toArray();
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
}

module.exports = LeagueService;
