const BotStatusTokens = require('../../../server/game/solo/BotStatusTokens');
const { getProfile } = require('../../../server/game/solo/BotProfile');
const { loadCards } = require('../../../server/services/CardDataLoader');

describe('Bot status tokens', function () {
    const setup = (bot, human = {}) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['anchornaut'],
                    dicepool: ['natural'],
                    ...human
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'koji-wolfcub',
                    dicepool: [],
                    ...bot
                }
            });
        };

    describe('Koji Wolfcub with a Luminous Seedling and a bigger unit', function () {
        beforeEach(setup({ inPlay: ['luminous-seedling', 'frostback-bear'] }));

        it('puts the token on the Seedling', function () {
            this.player1.endTurn();
            expect(this.luminousSeedling.status).toBe(1);
            expect(this.kojiWolfcub.status).toBe(0);
            expect(this.kojiWolfcub.exhausted).toBe(true);
        });
    });

    describe('Koji Wolfcub before statusTokens', function () {
        beforeEach(setup({ inPlay: ['luminous-seedling'] }));

        it('puts the token on himself', function () {
            this.player2.player.botProfile = 'tokensAnywhere';
            this.player2.player.profile = getProfile('tokensAnywhere');
            this.player1.endTurn();
            expect(this.kojiWolfcub.status).toBe(1);
        });
    });

    describe('Koji Wolfcub with no card that uses a token', function () {
        beforeEach(setup({ inPlay: ['iron-worker'] }, { inPlay: ['silver-snake'] }));

        it('keeps the ability', function () {
            this.player1.endTurn();
            expect(this.kojiWolfcub.exhausted).toBe(false);
            expect(this.kojiWolfcub.status).toBe(0);
            expect(this.ironWorker.status).toBe(0);
            expect(this.silverSnake.status).toBe(0);
        });
    });

    describe('Koji Wolfcub with a ready spell that uses tokens', function () {
        beforeEach(setup({ spellboard: ['chant-of-revenge'] }));

        it('puts the token on the spell', function () {
            this.chantOfRevenge.exhaust();
            this.player1.endTurn();
            expect(this.chantOfRevenge.status).toBe(1);
        });
    });

    describe('value', function () {
        beforeEach(
            setup(
                {
                    inPlay: ['luminous-seedling', 'iron-worker', 'seafoam-snapper'],
                    hand: ['wave-crash']
                },
                { inPlay: ['silver-snake', 'tidal-crab'] }
            )
        );

        it('depends on the card, its tokens and whose it is', function () {
            const bot = this.player2.player;
            const value = (card) => BotStatusTokens.value(bot, card);
            expect(value(this.luminousSeedling)).toBe(2);
            // any unit: Wave Crash, in hand, could spend it
            expect(value(this.ironWorker)).toBe(1);
            this.luminousSeedling.addToken('status');
            expect(value(this.luminousSeedling)).toBe(3);
            expect(value(this.ironWorker)).toBe(0);
            expect(value(this.seafoamSnapper)).toBe(1);
            this.seafoamSnapper.addToken('status');
            expect(value(this.seafoamSnapper)).toBe(0);
            expect(value(this.kojiWolfcub)).toBe(0);
            expect(value(this.silverSnake)).toBe(-1);
            expect(value(this.tidalCrab)).toBe(0.5);
        });
    });

    it('names only cards there are', function () {
        const loaded = loadCards();
        const ids = new Set(
            (Array.isArray(loaded) ? loaded : Object.values(loaded)).map((c) => c.stub)
        );
        expect(Object.keys(BotStatusTokens.TokenUses).filter((id) => !ids.has(id))).toEqual([]);
    });
});
