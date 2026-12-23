const { leagueDb } = require('./db');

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
