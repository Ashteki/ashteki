describe('Bot attacks with plannedAttack', function () {
    const setup = (player1InPlay, botInPlay) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: player1InPlay,
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile: 'default',
                    phoenixborn: 'saria-guideman',
                    inPlay: botInPlay,
                    spellboard: [],
                    hand: [],
                    // no charm die, so no Heart's Pull; no natural power die, so no dice power
                    dicepool: ['illusion', 'illusion', 'illusion', 'illusion']
                }
            });
        };

    describe('with no blockers in the way', function () {
        beforeEach(setup([], ['hammer-knight', 'iron-worker']));

        it('attacks the phoenixborn with every unit', function () {
            this.player1.endTurn();
            expect(this.aradelSummergaard.damage).toBe(5);
            expect(this.hammerKnight.exhausted).toBe(true);
            expect(this.ironWorker.exhausted).toBe(true);
        });
    });

    describe('when its only attacker would be chump blocked', function () {
        beforeEach(setup(['anchornaut'], ['hammer-knight']));

        it('attacks the chump blocker instead of the phoenixborn', function () {
            this.player1.endTurn();
            expect(this.game.attackState.target).toBe(this.anchornaut);
            expect(this.hammerKnight.isAttacker).toBe(true);
        });
    });

    describe('when the phoenixborn attack would be lethal', function () {
        beforeEach(setup(['iron-worker'], ['hammer-knight', 'mist-spirit']));

        it('attacks the phoenixborn', function () {
            this.aradelSummergaard.tokens.damage = 15;
            this.player1.endTurn();
            expect(this.game.attackState.target).toBe(this.aradelSummergaard);
        });
    });

    describe('with a natural power die and a chump blocker in the way', function () {
        beforeEach(function () {
            setup(['anchornaut'], ['hammer-knight']).call(this);
            this.player2.dicepool[0].magic = 'natural';
            this.player2.dicepool[0].level = 'power';
        });

        it('clears the blocker with the die power, then attacks the phoenixborn', function () {
            this.player1.endTurn();
            expect(this.anchornaut.location).toBe('discard');
            expect(this.aradelSummergaard.damage).toBe(3);
        });
    });
});
