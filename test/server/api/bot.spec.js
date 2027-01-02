const bot = require('../../../server/api/bot');

describe('GET /api/bot/games', function () {
    beforeEach(function () {
        this.key = 'key';
        bot.init(
            { get: (path, ...handlers) => (this.handlers = handlers) },
            {
                configService: { getValue: (name) => name === 'botGamesKey' && this.key },
                gameService: { findByPlayerName: async () => [] }
            }
        );
        this.ask = async (authorization, user) => {
            const res = jasmine.createSpyObj('res', ['send', 'status']);
            res.status.and.returnValue(res);
            await this.handlers.at(-1)({ get: () => authorization, query: {}, user }, res, fail);
            return res;
        };
    });

    it('answers a request with the key, without a login', async function () {
        const next = jasmine.createSpy('next');
        this.handlers[0]({ get: () => 'Bearer key' }, {}, next);
        expect(next).toHaveBeenCalledOnceWith();

        const res = await this.ask('Bearer key');
        expect(res.status).not.toHaveBeenCalled();
        expect(res.send.calls.mostRecent().args[0].success).toBe(true);
    });

    it('answers a site admin', async function () {
        const res = await this.ask('Bearer jwt', { permissions: { isAdmin: true } });
        expect(res.status).not.toHaveBeenCalled();
    });

    it('refuses others, and any key when none is set', async function () {
        expect((await this.ask('Bearer wrong')).status).toHaveBeenCalledWith(403);
        expect((await this.ask('Bearer jwt', { permissions: {} })).status).toHaveBeenCalledWith(
            403
        );

        this.key = '';
        expect((await this.ask('Bearer ')).status).toHaveBeenCalledWith(403);
    });
});
