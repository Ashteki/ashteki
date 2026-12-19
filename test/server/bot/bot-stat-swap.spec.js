describe('Bot stat swaps (statSwaps)', function () {
    const setup = (opponentUnits, botProfile, botUnits = []) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: opponentUnits,
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile,
                    phoenixborn: 'victoria-glassfire',
                    inPlay: botUnits,
                    hand: ['magnificence'],
                    dicepool: ['illusion', 'illusion', 'illusion', 'illusion']
                }
            });
        };

    // Frostback Bear (2/3) survives Magnificence's two points; swapped to 3/2, it does not
    describe('Magnificence against a unit the swap lets its damage destroy', function () {
        describe('with statSwap', function () {
            beforeEach(setup(['frostback-bear'], 'statSwap'));

            it('swaps the unit and destroys it', function () {
                this.player1.endTurn();
                expect(this.magnificence.location).toBe('discard');
                expect(this.frostbackBear.location).toBe('archives');
            });
        });

        describe('with default', function () {
            beforeEach(setup(['frostback-bear'], 'default'));

            it('does not destroy it', function () {
                this.player1.endTurn();
                expect(this.frostbackBear.location).toBe('play area');
            });
        });
    });

    describe('scoring Magnificence against a unit the swap lets its damage destroy', function () {
        beforeEach(setup(['frostback-bear'], 'statSwap'));

        it("scores the unit's death, not just the damage", function () {
            const player = this.player2.player;
            player.actions = { main: true, side: 1 };
            const scorer = player.botController.turnPolicy.scorer;
            const play = player.getAllActions().find((a) => a.card === this.magnificence);
            const withSwap = scorer.score(play);
            player.profile = Object.assign({}, player.profile, {
                statSwaps: false
            });
            const without = scorer.score(play);
            // the bear (2 attack + 3 life) destroyed, against 2 of its 3 life taken; the swap
            // is unread without statSwaps, which adds the flat score for an unknown part
            expect(withSwap - without).toBeGreaterThan(1.5);
        });
    });

    describe('scoring swap targets', function () {
        beforeEach(setup(['iron-worker', 'frostback-bear'], 'statSwap', ['blue-jaguar']));

        beforeEach(function () {
            this.policy = this.player2.player.botController.turnPolicy.scorer.policy;
            this.score = (card) => this.policy.scoreSwap(card, null, card);
        });

        it('sees nothing in swapping a unit with equal attack and life', function () {
            // Iron Worker is 2/2
            expect(this.score(this.ironWorker)).toBe(0);
        });

        it("counts its own unit's extra attack while it can attack this turn", function () {
            // Blue Jaguar 1/2 becomes 2/1
            this.player2.player.actions = { main: false, side: 1 };
            expect(this.score(this.blueJaguar)).toBe(0);
            this.player2.player.actions = { main: true, side: 1 };
            expect(this.score(this.blueJaguar)).toBe(1);
            this.blueJaguar.exhaust();
            expect(this.score(this.blueJaguar)).toBe(0);
        });

        it('avoids a swap that destroys its own unit', function () {
            this.blueJaguar.tokens.damage = 1;
            expect(this.score(this.blueJaguar)).toBeLessThan(0);
        });

        it('values a swap that destroys an opposing unit at once', function () {
            // Frostback Bear 2/3 with 2 damage becomes 3/2, destroyed
            this.frostbackBear.tokens.damage = 2;
            expect(this.score(this.frostbackBear)).toBeGreaterThan(20);
        });
    });

    describe("Magnificence's re-roll", function () {
        const rerollSetup = (botProfile) =>
            function () {
                this.setupTest({
                    mode: 'bot',
                    allowSetup: true,
                    player1: {
                        phoenixborn: 'aradel-summergaard',
                        inPlay: ['iron-worker'],
                        dicepool: ['natural', 'natural', 'charm', 'charm']
                    },
                    player2: {
                        dummy: true,
                        bot: true,
                        botProfile,
                        phoenixborn: 'victoria-glassfire',
                        hand: ['magnificence'],
                        dicepool: ['illusion', 'illusion', 'illusion', 'natural', 'charm']
                    }
                });
                // one illusion power die for the cost, the other four basic
                this.player2.dicepool.forEach(
                    (die, i) => (die.level = i === 0 ? 'power' : 'basic')
                );
                this.player2.player.actions = { main: true, side: 1 };
                this.play = () =>
                    this.player2.player.getAllActions().find((a) => a.card === this.magnificence);
                this.scorer = this.player2.player.botController.turnPolicy.scorer;
            };

        describe('as the bot plays it', function () {
            beforeEach(rerollSetup('default'));

            it('re-rolls its own ready basic dice', function () {
                const rerolled = [];
                this.game.on('onDiceRerolled', (event) => rerolled.push(...event.dice));
                this.player2.player.actions = { main: false, side: 1 };
                this.player1.player.actions = { main: true, side: 1 };
                this.player1.endTurn();
                expect(this.magnificence.location).toBe('discard');
                expect(rerolled.length).toBe(4);
                expect(rerolled.every((die) => die.owner === this.player2.player)).toBe(true);
            });
        });

        describe('scored with rerollValue', function () {
            beforeEach(rerollSetup('statSwap'));

            it('counts each basic die it would re-roll', function () {
                const play = this.play();
                const withFour = this.scorer.score(play);
                this.player2.dicepool[1].level = 'class';
                this.player2.dicepool[2].level = 'class';
                const withTwo = this.scorer.score(play);
                expect(withFour - withTwo).toBeCloseTo(0.2, 5);
            });

            it('scores less than an unread re-roll did', function () {
                const play = this.play();
                const read = this.scorer.score(play);
                this.player2.player.profile = Object.assign({}, this.player2.player.profile, {
                    rerollValue: 0
                });
                // unread, the re-roll is a flat 1 (UnknownScore); read, 4 basic dice at 0.1
                expect(this.scorer.score(play)).toBeCloseTo(read + 0.6, 5);
            });
        });
    });
});
