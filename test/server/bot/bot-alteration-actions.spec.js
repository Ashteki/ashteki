const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const BotCoverage = require('../../../server/game/solo/BotCoverage');
const { BoardModel, evaluate } = require('../../../server/game/solo/BotEvaluation');

describe('Bot alteration actions', function () {
    // Durah's report: a Shattered Sentinel kept the opponent's Hostage all round, while the bot
    // had a card in hand it could not use
    const setup = (botProfile) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'tash-cantasita',
                    hand: ['hostage'],
                    dicepool: ['illusion', 'illusion']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile,
                    phoenixborn: 'ethias-hollowbrook',
                    inPlay: ['shattered-sentinel'],
                    // a card the bot's dice cannot pay for
                    hand: ['molten-gold'],
                    deck: ['align'],
                    dicepool: ['astral', 'astral']
                }
            });
            this.player1.attachUpgrade(this.hostage, this.shatteredSentinel);
            this.bot = this.player2.player;
        };

    describe('with the default profile', function () {
        beforeEach(setup('default'));

        it('controls the Hostage on its unit and is offered Ransom', function () {
            expect(this.hostage.controller).toBe(this.bot);
            expect(this.shatteredSentinel.exhausted).toBe(true);
            const titles = this.bot.getAllActions().map((a) => a.title);
            expect(titles).toContain('Ransom');
        });

        it("reads Ransom as readying the unit and the opponent's draw, with nothing unread", function () {
            const ransom = this.bot.getAllActions().find((a) => a.title === 'Ransom');
            const coverage = BotCoverage.start();
            let score;
            try {
                score = new BotActionScorer(this.bot).score(ransom);
            } finally {
                BotCoverage.stop();
            }

            const entry = [...coverage.entries.values()].find((e) => e.id === 'hostage');
            expect(entry.outcomes.read).toBe(1);
            // the unit's worth unexhausted over its worth exhausted, less the card the Hostage's
            // owner draws (drawValue) and the card discarded to pay (discardCosts)
            const model = BoardModel.fromPlayer(this.bot);
            const exhausted = evaluate(model);
            model.me.units[0].exhausted = false;
            const ready = evaluate(model);
            expect(score).toBeCloseTo(ready - exhausted - 0.25 - 0.25, 5);
            expect(score).toBeGreaterThan(0.5);
        });

        it('uses Ransom, discarding the card it cannot use', function () {
            this.player1.endTurn();
            expect(this.hostage.location).toBe('discard');
            expect(this.shatteredSentinel.exhausted).toBe(false);
            expect(this.moltenGold.location).toBe('discard');
            // the Hostage's owner draws a card
            expect(this.bot.hand.length).toBe(0);
            expect(this.player1.hand.length).toBe(1);
        });
    });

    describe('with alterationsIgnored', function () {
        beforeEach(setup('alterationsIgnored'));

        it('leaves the Hostage on its unit', function () {
            this.player1.endTurn();
            expect(this.hostage.location).toBe('play area');
            expect(this.shatteredSentinel.exhausted).toBe(true);
        });
    });

    describe('with an alteration it does not control', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'tash-cantasita',
                    inPlay: ['iron-worker'],
                    hand: ['stasis'],
                    dicepool: ['time', 'time']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile: 'default',
                    phoenixborn: 'ethias-hollowbrook',
                    hand: ['molten-gold'],
                    dicepool: ['astral', 'astral']
                }
            });
            this.player1.attachUpgrade(this.stasis, this.ironWorker);
            expect(this.ironWorker.upgrades).toContain(this.stasis);
        });

        it("is not offered the action of an alteration on the opponent's unit", function () {
            const titles = this.player2.player.getAllActions().map((a) => a.title);
            expect(titles).not.toContain('Unchain');
        });
    });
});
