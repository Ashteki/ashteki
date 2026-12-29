const {
    abilityCount,
    blockScore,
    fight,
    unitValue
} = require('../../../server/game/solo/BotCombat');
const { getProfile } = require('../../../server/game/solo/BotProfile');

describe('BotCombat', function () {
    const unit = (attack, life, damage = 0) => ({ attack, life, damage });

    it('counts wounds against life', function () {
        expect(fight(unit(2, 2), unit(1, 3, 1))).toEqual({
            attackerDies: false,
            defenderDies: true
        });
        expect(unitValue(unit(2, 3, 1))).toBe(4);
    });

    it('takes no damage in a fight when it prevents all damage', function () {
        const shielded = { ...unit(2, 3, 2), preventsAllDamage: true };
        expect(fight(unit(1, 1), shielded, false)).toEqual({
            attackerDies: false,
            defenderDies: false
        });
        expect(fight(unit(1, 1), unit(2, 3, 2), false).defenderDies).toBe(true);
    });

    it('adds the ability weight for each ability a unit has', function () {
        const card = {
            attack: 1,
            life: 2,
            damage: 0,
            actions: [{}],
            getReactions: () => [{}, {}],
            persistentEffects: [{}]
        };
        expect(abilityCount(card)).toBe(4);
        expect(unitValue(card)).toBe(3);
        expect(unitValue(card, 0.5)).toBe(5);
        // a plain model of a unit has no abilities to count
        expect(abilityCount(unit(2, 3))).toBe(0);
        expect(unitValue(unit(2, 3), 1)).toBe(5);
    });

    it('lets an exhausted unit take its damage without striking back', function () {
        expect(fight(unit(3, 1), unit(3, 3), false).attackerDies).toBe(false);
        expect(fight(unit(3, 1), unit(3, 3), true).attackerDies).toBe(true);
    });

    it('scores a block that survives above a trade, and a trade above a chump block', function () {
        const attacker = unit(2, 2);
        const survives = blockScore(attacker, unit(1, 3));
        const trade = blockScore(attacker, unit(2, 2));
        const chump = blockScore(attacker, unit(0, 1));
        expect(survives).toBeGreaterThan(trade);
        expect(trade).toBeGreaterThan(chump);
        expect(chump).toBeLessThan(0);
    });

    it('lets a Quick Strike attacker destroy its defender before it strikes back', function () {
        const quick = Object.assign(unit(2, 1), { quickStrike: true });
        expect(fight(quick, unit(1, 2))).toEqual({ attackerDies: false, defenderDies: true });
        // a defender that survives the first blow still strikes back
        expect(fight(quick, unit(1, 3))).toEqual({ attackerDies: true, defenderDies: false });
        expect(fight(unit(2, 1), unit(1, 2))).toEqual({ attackerDies: true, defenderDies: true });
    });

    it('counts an astral die on a unit as preventing 1 damage', function () {
        const shielded = Object.assign(unit(1, 1), { dieUpgrades: [{ magic: 'astral' }] });
        expect(fight(unit(1, 3), shielded).defenderDies).toBe(false);
        expect(fight(unit(2, 3), shielded).defenderDies).toBe(true);
    });

    it('counts armor against the damage of each blow', function () {
        const armored = Object.assign(unit(3, 3), { armor: 1 });
        expect(fight(unit(3, 3), armored)).toEqual({ attackerDies: true, defenderDies: false });
        expect(fight(armored, unit(3, 3))).toEqual({ attackerDies: false, defenderDies: true });
    });
});

describe('BotProfile', function () {
    it('turns smart defence and the planned attack on by default, not in baseline', function () {
        expect(getProfile('baseline').smartDefence).toBe(false);
        expect(getProfile().smartDefence).toBe(true);
        expect(getProfile().plannedAttack).toBe(true);
        expect(getProfile('baseline').plannedAttack).toBe(false);
    });

    it('names the known profiles when given an unknown one', function () {
        expect(() => getProfile('clever')).toThrowError(/baseline, default/);
    });
});

describe('Bot attacks with the default profile', function () {
    const setup = (player1InPlay, botOptions) =>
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
                player2: Object.assign(
                    {
                        dummy: true,
                        bot: true,
                        phoenixborn: 'saria-guideman',
                        spellboard: [],
                        hand: [],
                        // no charm die, so no Heart's Pull; no natural die, so no dice power
                        dicepool: ['illusion', 'illusion', 'illusion', 'illusion'],
                        botProfile: 'default'
                    },
                    botOptions
                )
            });
        };

    describe('when a unit can kill a unit and survive', function () {
        // attacking Mist Spirit makes Aradel guard; attacking Aradel makes Mist Spirit chump
        // block, which kills it and clears the way for next turn
        describe('without pbDamageByLife and blockCost (attackFlat)', function () {
            beforeEach(
                setup(['mist-spirit'], { inPlay: ['iron-worker'], botProfile: 'attackFlat' })
            );

            it('attacks that unit', function () {
                this.player1.endTurn();
                expect(this.ironWorker.isAttacker).toBe(true);
                expect(this.game.attackState.target).toBe(this.mistSpirit);
            });
        });

        describe('with default, which counts the damage a chump block deals back', function () {
            beforeEach(setup(['mist-spirit'], { inPlay: ['iron-worker'] }));

            it('attacks that unit', function () {
                this.player1.endTurn();
                expect(this.ironWorker.isAttacker).toBe(true);
                expect(this.game.attackState.target).toBe(this.mistSpirit);
            });
        });

        describe('with them, and what attacking costs left out (exhaustionFree)', function () {
            beforeEach(
                setup(['mist-spirit'], { inPlay: ['iron-worker'], botProfile: 'exhaustionFree' })
            );

            it('attacks the phoenixborn, expecting the chump block', function () {
                this.player1.endTurn();
                expect(this.ironWorker.isAttacker).toBe(true);
                expect(this.game.attackState.target).toBe(this.aradelSummergaard);
            });
        });
    });

    describe('when every attack would lose its unit', function () {
        beforeEach(setup(['iron-worker'], { inPlay: ['mist-spirit'] }));

        it('does not attack', function () {
            this.player1.endTurn();
            expect(this.mistSpirit.exhausted).toBe(false);
            expect(this.player1).toHavePrompt('Select dice to keep');
        });
    });

    describe('with the baseline profile, when every attack would lose its unit', function () {
        beforeEach(setup(['iron-worker'], { inPlay: ['mist-spirit'], botProfile: 'baseline' }));

        it('attacks the phoenixborn anyway', function () {
            this.player1.endTurn();
            expect(this.mistSpirit.isAttacker).toBe(true);
            expect(this.game.attackState.target).toBe(this.aradelSummergaard);
        });
    });

    describe('when only 1 damage would get past a blocker that destroys an attacker', function () {
        describe('without pbDamageByLife and blockCost (attackFlat)', function () {
            beforeEach(
                setup(['iron-worker'], {
                    inPlay: ['mist-spirit', 'mist-spirit'],
                    botProfile: 'attackFlat'
                })
            );

            it('does not attack', function () {
                this.player1.endTurn();
                expect(this.player2.player.unitsInPlay.some((u) => u.exhausted)).toBe(false);
                expect(this.player1).toHavePrompt('Select dice to keep');
            });
        });

        describe('with them', function () {
            beforeEach(setup(['iron-worker'], { inPlay: ['mist-spirit', 'mist-spirit'] }));

            // the block costs Iron Worker a wound and its exhaustion, which with the 1 damage
            // outweighs the Mist Spirit lost
            it('attacks the phoenixborn with both', function () {
                this.player1.endTurn();
                expect(this.game.attackState.target).toBe(this.aradelSummergaard);
                expect(this.player2.player.unitsInPlay.every((u) => u.isAttacker)).toBe(true);
            });
        });
    });

    describe('when enough damage would get past the blockers to win', function () {
        beforeEach(setup(['iron-worker'], { inPlay: ['iron-worker', 'iron-worker'] }));

        it('attacks the phoenixborn with every unit', function () {
            this.aradelSummergaard.tokens.damage = 14;
            this.player1.endTurn();
            const attackers = this.player2.player.unitsInPlay;
            expect(attackers.every((u) => u.isAttacker)).toBe(true);
            expect(this.game.attackState.target).toBe(this.aradelSummergaard);
        });
    });
});

describe('Bot defence choices', function () {
    const setup = (player1InPlay, botInPlay, botProfile) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: player1InPlay,
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile,
                    phoenixborn: 'saria-guideman',
                    inPlay: botInPlay,
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                }
            });
        };

    const attackPhoenixborn = function (attacker) {
        this.player1.clickAttack(this.sariaGuideman);
        this.player1.clickCard(attacker);
        this.player1.clickPrompt('Done');
    };

    describe('against a phoenixborn attack, with a unit that would win the fight', function () {
        beforeEach(setup(['mist-spirit'], ['iron-worker']));

        it('blocks with it', function () {
            attackPhoenixborn.call(this, this.mistSpirit);
            expect(this.mistSpirit.location).toBe('archives');
            expect(this.sariaGuideman.damage).toBe(0);
        });
    });

    describe('with the baseline profile, against a phoenixborn attack', function () {
        beforeEach(setup(['mist-spirit'], ['iron-worker'], 'baseline'));

        it('does not block with a unit that cannot guard', function () {
            attackPhoenixborn.call(this, this.mistSpirit);
            expect(this.sariaGuideman.damage).toBe(1);
        });
    });

    describe('with chumpBlocks, against a phoenixborn attack', function () {
        it('chump blocks with a unit worth less than the damage it stops', function () {
            setup(['hammer-knight'], ['anchornaut'], 'default').call(this);
            attackPhoenixborn.call(this, this.hammerKnight);
            this.player1.clickPrompt('Done'); // no Aftershock
            expect(this.anchornaut.location).toBe('discard');
            expect(this.sariaGuideman.damage).toBe(0);
        });

        it('does not chump block with a unit worth more than the damage', function () {
            setup(['hammer-knight'], ['iron-worker'], 'default').call(this);
            attackPhoenixborn.call(this, this.hammerKnight);
            expect(this.ironWorker.location).toBe('play area');
            expect(this.sariaGuideman.damage).toBe(3);
        });
    });

    describe('against a phoenixborn attack, with only a unit that would die', function () {
        beforeEach(setup(['hammer-knight'], ['anchornaut']));

        it('blocks with it when the damage would destroy the phoenixborn', function () {
            this.sariaGuideman.tokens.damage = 18;
            attackPhoenixborn.call(this, this.hammerKnight);
            this.player1.clickPrompt('Done'); // no Aftershock
            expect(this.anchornaut.location).toBe('discard');
            expect(this.sariaGuideman.damage).toBe(18);
        });
    });

    describe('when a unit that would be destroyed is attacked', function () {
        beforeEach(setup(['iron-worker'], ['mist-spirit']));

        it('guards it with the phoenixborn', function () {
            this.player1.clickAttack(this.mistSpirit);
            this.player1.clickCard(this.ironWorker);
            expect(this.player1).toHavePrompt('Opponent WILL guard!');
            this.player1.clickPrompt('Ok');
            expect(this.mistSpirit.location).toBe('play area');
            expect(this.sariaGuideman.damage).toBe(2);
        });
    });

    describe('when a unit is attacked by an armored unit it cannot get through', function () {
        beforeEach(setup(['celestial-knight'], ['cerasaurus-mount']));

        it('guards it with the phoenixborn rather than lose it for nothing', function () {
            this.player1.clickAttack(this.cerasaurusMount);
            this.player1.clickCard(this.celestialKnight);
            expect(this.player1).toHavePrompt('Opponent WILL guard!');
            this.player1.clickPrompt('Ok');
            expect(this.cerasaurusMount.location).toBe('play area');
        });
    });

    describe('with pbGuardTrades, when a unit that would trade is attacked', function () {
        beforeEach(setup(['iron-worker'], ['iron-worker'], 'guardTrades'));

        it('guards it with the phoenixborn', function () {
            const botWorker = this.player2.player.unitsInPlay[0];
            this.player1.clickAttack(botWorker);
            this.player1.clickCard(this.player1.player.unitsInPlay[0]);
            expect(this.player1).toHavePrompt('Opponent WILL guard!');
            this.player1.clickPrompt('Ok');
            expect(botWorker.location).toBe('play area');
        });
    });

    describe('with pbGuardTrades, when a cheap unit that would be destroyed is attacked', function () {
        beforeEach(setup(['iron-worker'], ['mist-spirit'], 'guardTrades'));

        it('keeps the guard for a unit worth more', function () {
            this.player1.clickAttack(this.mistSpirit);
            this.player1.clickCard(this.ironWorker);
            expect(this.player1).not.toHavePrompt('No guard');
            expect(this.player1).not.toHavePrompt('Opponent guard roll');
            expect(this.sariaGuideman.damage).toBe(0);
        });
    });

    describe('when a unit that would survive is attacked', function () {
        beforeEach(setup(['mist-spirit'], ['iron-worker']));

        it('does not guard it', function () {
            this.player1.clickAttack(this.ironWorker);
            this.player1.clickCard(this.mistSpirit);
            expect(this.player1).not.toHavePrompt('No guard');
            expect(this.player1).not.toHavePrompt('Opponent guard roll');
            expect(this.sariaGuideman.damage).toBe(0);
            expect(this.ironWorker.damage).toBe(1);
        });
    });
});

describe('BotCombat abilityCount', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['mist-spirit', 'iron-rhino', 'light-bringer'],
                dicepool: ['divine', 'illusion', 'charm', 'charm'],
                spellboard: [],
                hand: ['power-through']
            },
            player2: {
                phoenixborn: 'coal-roarkwin',
                inPlay: ['iron-worker'],
                dicepool: ['natural', 'natural', 'charm', 'charm']
            }
        });
    });

    it('counts no keyword abilities for a unit without keywords', function () {
        expect(abilityCount(this.mistSpirit)).toBe(0);
    });

    it('counts each printed keyword once, not the effect that adds it as well', function () {
        // gigantic and overkill, from one persistent effect
        expect(abilityCount(this.ironRhino)).toBe(2);
    });

    it('counts a keyword the unit gains', function () {
        this.player1.clickCard(this.powerThrough);
        this.player1.clickPrompt('Play this alteration');
        this.player1.clickCard(this.mistSpirit);
        expect(this.mistSpirit.getKeywordValue('overkill')).toBe(1);
        expect(abilityCount(this.mistSpirit)).toBe(1);
    });

    it('does not count an ability that triggers as the unit enters play', function () {
        expect(abilityCount(this.lightBringer)).toBe(0);
    });
});
