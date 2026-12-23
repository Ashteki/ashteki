const Sentry = require('@sentry/node');
const logger = require('../../server/log');
const LobbyServer = require('../../server/lobbyserver');

describe('the lobby error middleware', function () {
    beforeEach(function () {
        spyOn(logger, 'error');
        spyOn(Sentry, 'captureException');
        this.res = {
            headersSent: false,
            status: jasmine.createSpy('status').and.callFake(() => this.res),
            send: jasmine.createSpy('send')
        };
        this.next = jasmine.createSpy('next');
    });

    it('reports a server error to Sentry and answers an API call', function () {
        const err = new Error('database unavailable');

        LobbyServer.handleError(err, { xhr: true }, this.res, this.next);

        expect(Sentry.captureException).toHaveBeenCalledWith(err);
        expect(this.res.status).toHaveBeenCalledWith(500);
        expect(this.res.send).toHaveBeenCalledWith({ success: false });
        expect(this.next).not.toHaveBeenCalled();
    });

    it('reports an error with a 5xx status', function () {
        const err = Object.assign(new Error('bad gateway'), { status: 502 });

        LobbyServer.handleError(err, { xhr: false }, this.res, this.next);

        expect(Sentry.captureException).toHaveBeenCalledWith(err);
        expect(this.next).toHaveBeenCalledWith(err);
    });

    it('does not report a client error such as a bad request', function () {
        const err = Object.assign(new Error('bad json'), { statusCode: 400 });

        LobbyServer.handleError(err, { xhr: false }, this.res, this.next);

        expect(Sentry.captureException).not.toHaveBeenCalled();
        expect(logger.error).toHaveBeenCalledWith(err);
        expect(this.next).toHaveBeenCalledWith(err);
    });
});
