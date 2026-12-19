describe('Bot repeated damage', function () {
    describe('Reverberate with a copy in the discard pile', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['iron-rhino', 'iron-worker', 'false-demon'],
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'lulu-firststone',
                    inPlay: [],
                    hand: ['reverberate'],
                    discard: ['reverberate'],
                    deck: ['purge', 'abundance', 'sympathy-pain'],
                    dicepool: ['sympathy', 'sympathy', 'natural', 'time', 'charm']
                }
            });
        });

        it('deals both points to a 2-life unit it can destroy, not to a bigger unit', function () {
            this.player1.endTurn();

            // 1 damage, then 1 for the copy in the discard pile: together they destroy a
            // 2-life unit, where 1 at a time on the Iron Rhino destroys nothing
            expect(this.ironRhino.damage).toBe(0);
            expect(
                [this.ironWorker, this.falseDemon].filter((unit) => unit.location !== 'play area')
                    .length
            ).toBe(1);
        });
    });

    describe('Reverberate with an exhausted and a ready unit of the same value', function () {
        // Durah's game 4: two 2/2 Stellar Oracles, one exhausted; both points went on the
        // exhausted one, which could neither block nor attack this round
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['stellar-oracle', 'stellar-oracle'],
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'lulu-firststone',
                    inPlay: [],
                    hand: ['reverberate'],
                    discard: ['reverberate'],
                    deck: ['purge', 'abundance', 'sympathy-pain'],
                    dicepool: ['sympathy', 'sympathy', 'natural', 'time', 'charm']
                }
            });
            [this.exhaustedOracle, this.readyOracle] = this.player1.player.unitsInPlay;
            this.exhaustedOracle.exhaust();
        });

        it('destroys the ready one', function () {
            this.player1.endTurn();
            expect(this.readyOracle.location).toBe('archives');
            expect(this.exhaustedOracle.location).toBe('play area');
            expect(this.exhaustedOracle.damage).toBe(0);
        });
    });

    describe('Reverberate with two copies in the discard pile', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['iron-rhino', 'frostback-bear'],
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'lulu-firststone',
                    inPlay: [],
                    hand: ['reverberate'],
                    discard: ['reverberate', 'reverberate'],
                    deck: ['purge', 'abundance', 'sympathy-pain'],
                    dicepool: ['sympathy', 'sympathy', 'natural', 'time', 'charm']
                }
            });
        });

        it('counts the points still to come when choosing each one', function () {
            this.player1.endTurn();

            // three points destroy the 3-life Frostback Bear; the second, with one to come,
            // still goes on it
            expect(this.frostbackBear.location).not.toBe('play area');
            expect(this.ironRhino.damage).toBe(0);
        });
    });
});
