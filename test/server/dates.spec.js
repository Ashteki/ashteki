// Date handling in the engine (dayjs): time limit, disconnection timeouts and the game log.
const TimeLimit = require('../../server/game/TimeLimit');
const Player = require('../../server/game/player');
const PlainTextGameChatFormatter = require('../../server/game/PlainTextGameChatFormatter');

// local time, as the server formats it
const fixedNow = new Date(2026, 2, 5, 19, 7, 9);

describe('engine dates', function () {
    beforeEach(function () {
        jasmine.clock().install();
        jasmine.clock().mockDate(fixedNow);
    });

    afterEach(function () {
        jasmine.clock().uninstall();
    });

    describe('TimeLimit', function () {
        beforeEach(function () {
            this.game = { useGameTimeLimit: true, timeExpired: jasmine.createSpy('timeExpired') };
            this.timeLimit = new TimeLimit(this.game, 10);
            this.timeLimit.startedAt = new Date(fixedNow.getTime() - 10 * 60 * 1000 + 1000);
        });

        it('does not expire before the limit', function () {
            this.timeLimit.checkForTimeLimitReached();

            expect(this.game.timeExpired).not.toHaveBeenCalled();
            expect(this.timeLimit.isTimeLimitReached).toBe(false);
        });

        it('expires once the limit has passed', function () {
            jasmine.clock().tick(1000);

            this.timeLimit.checkForTimeLimitReached();

            expect(this.game.timeExpired).toHaveBeenCalledTimes(1);
            expect(this.timeLimit.isTimeLimitReached).toBe(true);
        });
    });

    describe('Player isAwol', function () {
        const isAwol = Object.getOwnPropertyDescriptor(Player.prototype, 'isAwol').get;
        const minutesAgo = (minutes, seconds = 0) =>
            new Date(fixedNow.getTime() - (minutes * 60 + seconds) * 1000);

        it('is false up to 3 whole minutes after disconnecting', function () {
            expect(isAwol.call({ disconnectedAt: minutesAgo(3, 59) })).toBe(false);
        });

        it('is true from 4 whole minutes after disconnecting', function () {
            expect(isAwol.call({ disconnectedAt: minutesAgo(4) })).toBe(true);
        });
    });

    describe('plain text game log', function () {
        it('starts each line with the local date and time', function () {
            const formatter = new PlainTextGameChatFormatter({
                messages: [{ date: fixedNow, message: ['Hello'] }]
            });

            expect(formatter.format()).toBe('2026-03-05 19:07:09 Hello');
        });
    });

    describe('game start message', function () {
        it('shows the start time with a four-digit year', function () {
            this.setupTest({
                player1: { phoenixborn: 'aradel-summergaard' },
                player2: { phoenixborn: 'coal-roarkwin' }
            });

            const setupMessage = this.game
                .getPlainTextLog()
                .split('\n')
                .find((line) => line.includes('Game started at'));

            expect(setupMessage).toMatch(/Game started at: \d\d-\d\d-\d{4} \d\d:\d\d$/);
        });
    });
});
