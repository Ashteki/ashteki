const LeagueService = require('../../server/services/LeagueService');

describe('the league service', function () {
    beforeEach(function () {
        this.savedUrl = process.env.LEAGUEDB_URL;
        delete process.env.LEAGUEDB_URL;
        this.configService = { getValue: () => undefined };
    });

    afterEach(function () {
        if (this.savedUrl !== undefined) {
            process.env.LEAGUEDB_URL = this.savedUrl;
        }
    });

    it('can be made without a league database, so the lobby still starts', function () {
        expect(() => new LeagueService(this.configService)).not.toThrow();
    });

    it('fails a request for pairings when there is no league database', async function () {
        const service = new LeagueService(this.configService);

        await expectAsync(service.getLatest('tag')).toBeRejectedWithError(
            'No MongoDB connection URL'
        );
    });
});
