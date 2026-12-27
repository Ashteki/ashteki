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

    it('finds a pairing in the last two rounds of either league, with its names linked', async function () {
        const service = new LeagueService(this.configService);
        spyOn(service, 'getPrevious').and.callFake(async (tag) =>
            tag === 'ffl' ? [{ pairings: [{ player1: 'Al', player2: 'BYE', id: 'p1' }] }] : []
        );
        spyOn(service, 'getNameLinks').and.resolveTo([{ discordName: 'Al', ashtekiName: 'alice' }]);

        expect(await service.findCurrentPairing('p1')).toEqual({
            tag: 'ffl',
            pairing: {
                player1: 'Al',
                player2: 'BYE',
                id: 'p1',
                ashtekiP1: 'alice',
                ashtekiP2: undefined
            }
        });
        expect(await service.findCurrentPairing('p2')).toBeNull();
        expect(await service.findCurrentPairing(undefined)).toBeNull();
    });
});
