const BotGameRunner = require('../../../server/game/solo/BotGameRunner');
const { seededRandom } = require('../../../server/game/solo/BotMatchups');
const { ReplayPlayout, leads } = require('../../../server/game/solo/ReplayPlayout');
const ReplayPosition = require('../../../server/game/solo/ReplayPosition');
const { turnStarts } = require('../../../server/game/solo/ReplayAgreement');
const { Pseudonyms, fromJson } = require('../../../server/game/solo/ReplayFile');
const { loadCards } = require('../../../server/services/CardDataLoader');
const { loadPrecons } = require('../../../server/services/PreconDataLoader');

describe('ReplayPlayout', function () {
    beforeAll(function () {
        this.random = Math.random;
        const cards = loadCards();
        const aparty = loadPrecons().filter((d) => d.groupName === 'aparty');
        const snapshots = [];
        new BotGameRunner({ cards }).playGame(aparty[0], aparty[1], 'replay-playout-test', {
            firstPlayer: 'bot1',
            onSnapshot: (s) => snapshots.push(s)
        });
        this.replay = fromJson({ replay: snapshots }, new Pseudonyms());
        this.cards = cards;
        this.playout = new ReplayPlayout({ cards });
        this.snapshot = this.replay.snapshots[turnStarts(this.replay)[2].index];
    });

    afterAll(function () {
        Math.random = this.random;
    });

    it('gives each seat its own profile', function () {
        const built = new ReplayPosition({ cards: this.cards }).build(this.replay, this.snapshot, {
            profile: 'default',
            profiles: { [turnStarts(this.replay)[2].player]: 'baseline' }
        });
        expect(built.player.profile.name).toBe('baseline');
        expect(built.player.opponent.profile.name).toBe('default');
    });

    it('plays the position to the end of the game', function () {
        const result = this.playout.play(this.replay, this.snapshot, {
            seat: 'default',
            opponent: 'default'
        });
        expect(result.outcome).toBe('won');
        expect(result.errors).toEqual([]);
        expect(result.seat).toBe(turnStarts(this.replay)[2].player);
        expect(result.seatWon).toBe(result.winner === result.seat);
        expect(result.rounds).toBeGreaterThan(0);
    });

    it('plays the same game again with the same seed', function () {
        const play = () => {
            Math.random = seededRandom(7);
            return this.playout.play(this.replay, this.snapshot, {
                seat: 'default',
                opponent: 'default'
            });
        };
        const first = play();
        const second = play();
        expect(second.winner).toBe(first.winner);
        expect(second.rounds).toBe(first.rounds);
    });

    it("measures the seat's leads from the rebuilt game", function () {
        const built = new ReplayPosition({ cards: this.cards }).build(this.replay, this.snapshot);
        const seat = built.player;
        const value = (player) =>
            player.unitsInPlay.reduce((sum, u) => sum + u.attack + u.life - u.damage, 0);
        const lead = leads(seat);
        expect(lead.board).toBe(value(seat) - value(seat.opponent));
        expect(lead.life).toBe(
            seat.phoenixborn.life -
                seat.phoenixborn.damage -
                (seat.opponent.phoenixborn.life - seat.opponent.phoenixborn.damage)
        );
    });
});
