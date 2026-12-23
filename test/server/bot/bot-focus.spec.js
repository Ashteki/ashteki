const BotFocus = require('../../../server/game/solo/BotFocus');

// nosuchmethod's report (2026-12-23): the bot played Resonance on Summon Vampire Bat Swarm, which
// has no focus ability. Resonance's target was ranked like any other (all the same, so chosen at
// random), and it was scored as a ready spell of its own
describe('Bot playing Resonance', function () {
    const setup = (spellboard, botProfile = 'default') =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: [],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile,
                    phoenixborn: 'saria-guideman',
                    inPlay: [],
                    spellboard,
                    hand: ['resonance'],
                    dicepool: ['sympathy', 'sympathy', 'sympathy', 'sympathy', 'illusion']
                }
            });
        };

    const resonancePlays = (test) =>
        test.player2.player.getAllActions().filter((action) => action.card === test.resonance);

    describe('reading focus abilities from the cards', function () {
        beforeEach(setup(['summon-vampire-bat-swarm', 'summon-masked-wolf', 'summon-iron-rhino']));

        it('finds them in the spells that have one', function () {
            expect(BotFocus.hasFocusAbility(this.summonMaskedWolf)).toBe(true);
            expect(BotFocus.hasFocusAbility(this.summonIronRhino)).toBe(true);
            expect(BotFocus.hasFocusAbility(this.summonVampireBatSwarm)).toBe(false);
        });

        it('knows Resonance focuses the spell it goes under', function () {
            expect(BotFocus.focusesAnother(this.resonance)).toBe(true);
            expect(BotFocus.focusesAnother(this.summonMaskedWolf)).toBe(false);
        });
    });

    describe('with only a spell with no focus ability', function () {
        beforeEach(setup(['summon-vampire-bat-swarm']));

        it('does not consider playing it', function () {
            expect(resonancePlays(this).length).toBe(0);
        });

        it('keeps it in hand through its turn', function () {
            this.player1.endTurn();
            expect(this.resonance.location).toBe('hand');
        });
    });

    describe('with only a spell with no focus ability, with focusFlat', function () {
        beforeEach(setup(['summon-vampire-bat-swarm'], 'focusFlat'));

        it('considers playing it, as before', function () {
            expect(resonancePlays(this).length).toBeGreaterThan(0);
        });
    });

    describe('with a spell with a focus ability and one without', function () {
        beforeEach(setup(['summon-vampire-bat-swarm', 'summon-masked-wolf']));

        it('considers playing it', function () {
            expect(resonancePlays(this).length).toBeGreaterThan(0);
        });

        it('plays it in its turn, under the spell with the focus ability', function () {
            this.player1.endTurn();
            expect(this.resonance.location).toBe('spellboard');
            expect(this.resonance.cardSlot).toBe('summon-masked-wolf');
        });

        it('ranks the spell with the focus ability first as its target', function () {
            const policy = this.player2.player.botController.policy;
            const play = resonancePlays(this)[0];
            const context = play.createContext(this.player2.player);
            context.source = this.resonance;
            const ranked = policy.rankTargets(
                [],
                [this.summonVampireBatSwarm, this.summonMaskedWolf],
                context
            );
            expect(ranked[0].card).toBe(this.summonMaskedWolf);
            expect(ranked[1].score).toBeLessThan(0);
        });
    });
});
