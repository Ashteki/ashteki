// nosuchmethod's report (2026-12-21, the bot playing Harold Westraven): the bot used Full Moon (+1
// attack to its unit for the rest of the turn) three times and never attacked in those turns. A
// lasting effect scored a flat bonus whatever it set up, and Full Moon costs no dice
describe('Bot using an attack boost for the turn', function () {
    const withSummon = ['full-moon', 'summon-vampire-bat-swarm'];
    const setup = (
        botInPlay,
        botProfile = 'default',
        player1InPlay = [],
        spellboard = ['full-moon']
    ) =>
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
                    botProfile,
                    phoenixborn: 'harold-westraven',
                    inPlay: botInPlay,
                    spellboard,
                    archives: ['vampire-bat-swarm'],
                    // no natural power die, so no dice power
                    dicepool: ['ceremonial', 'sympathy', 'illusion', 'illusion']
                }
            });
        };

    describe('when its unit can attack the phoenixborn unblocked', function () {
        beforeEach(setup(['iron-worker']));

        it('uses Full Moon, then attacks with the unit', function () {
            const attack = this.ironWorker.attack;
            this.player1.endTurn();
            expect(this.fullMoon.exhausted).toBe(true);
            expect(this.aradelSummergaard.damage).toBe(attack + 1);
        });
    });

    describe('with a ready unit and a bigger exhausted one', function () {
        beforeEach(setup(['iron-worker', 'hammer-knight']));

        it('boosts the unit that attacks', function () {
            this.hammerKnight.exhaust();
            const attack = this.ironWorker.attack;
            this.player1.endTurn();
            expect(this.fullMoon.exhausted).toBe(true);
            expect(this.aradelSummergaard.damage).toBe(attack + 1);
        });
    });

    describe("with Strengthen and Harold Westraven's side action", function () {
        // both take the side action: Strengthen's +2 is for the attack, Harold's ability is not
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: [],
                    dicepool: ['natural', 'natural'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'harold-westraven',
                    inPlay: ['iron-worker'],
                    spellboard: ['strengthen'],
                    dicepool: ['illusion', 'illusion', 'illusion', 'illusion']
                }
            });
        });

        it('uses Strengthen, then attacks with it', function () {
            const attack = this.ironWorker.attack;
            this.player1.endTurn();
            expect(this.strengthen.exhausted).toBe(true);
            expect(this.aradelSummergaard.damage).toBe(attack + 2);
        });
    });

    describe('once its main action is spent', function () {
        // as in the game: Hammer Knight blocks Iron Worker and survives, so the bot summons a
        // Vampire Bat Swarm with its main action instead of attacking; its unit cannot attack
        // after that
        beforeEach(setup(['iron-worker'], 'default', ['hammer-knight'], withSummon));

        it('does not use Full Moon', function () {
            this.player1.endTurn();
            expect(this.vampireBatSwarm.location).toBe('play area');
            expect(this.fullMoon.exhausted).toBe(false);
        });
    });

    describe('once its main action is spent, with turnEffectsFlat', function () {
        beforeEach(setup(['iron-worker'], 'turnEffectsFlat', ['hammer-knight'], withSummon));

        it('uses Full Moon anyway, as before', function () {
            this.player1.endTurn();
            expect(this.vampireBatSwarm.location).toBe('play area');
            expect(this.fullMoon.exhausted).toBe(true);
        });
    });
});
