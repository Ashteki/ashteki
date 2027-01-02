// where winston keeps a formatted line
const MESSAGE = Symbol.for('message');

const logger = require('../../server/log');

describe('The log', function () {
    beforeEach(function () {
        this.lines = [];
        spyOn(logger.transports[0], 'log').and.callFake((info, next) => {
            this.lines.push(info[MESSAGE]);
            next();
        });
        logger.transports[1].silent = true;
    });

    afterEach(function () {
        logger.transports[1].silent = false;
    });

    it('has the stack of an error, on its own or after a message', function () {
        logger.error(new Error('first'));
        logger.error('Could not do it', new Error('second'));
        logger.info('all well');

        expect(this.lines[0]).toMatch(/first[^]*at .*log\.spec\.js/);
        expect(this.lines[1]).toMatch(/Could not do it[^]*second[^]*at .*log\.spec\.js/);
        expect(this.lines[2]).toMatch(/all well$/);
    });
});
