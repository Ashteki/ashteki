const TimeLimit = require('../../server/game/TimeLimit');

describe('TimeLimit', function () {
    beforeEach(function () {
        jasmine.clock().install();
        jasmine.clock().mockDate(new Date(2027, 0, 1));
        this.game = { useGameTimeLimit: true, timeExpired: jasmine.createSpy('timeExpired') };
        this.timeLimit = new TimeLimit(this.game, 1);
        this.check = spyOn(this.timeLimit, 'checkForTimeLimitReached').and.callThrough();
        this.timeLimit.startTimer();
        jasmine.clock().tick(5000);
        expect(this.check).toHaveBeenCalledTimes(5);
    });

    afterEach(function () {
        jasmine.clock().uninstall();
    });

    it('stops checking when stopped, so that the game can leave memory', function () {
        this.timeLimit.stopTimer();
        jasmine.clock().tick(120000);

        expect(this.check).toHaveBeenCalledTimes(5);
        expect(this.game.timeExpired).not.toHaveBeenCalled();
    });

    it('says once that the time is up, then stops checking', function () {
        jasmine.clock().tick(120000);

        expect(this.game.timeExpired).toHaveBeenCalledTimes(1);
        expect(this.check).toHaveBeenCalledTimes(60);
        expect(this.timeLimit.isTimeLimitReached).toBe(true);
    });
});
