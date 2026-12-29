const { abilityCount } = require('../../../server/game/solo/BotCombat');

describe('Bot attacks with plannedAttack', function () {
    const setup = (player1InPlay, botInPlay, botProfile = 'default', botHand = []) =>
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
                    phoenixborn: 'saria-guideman',
                    inPlay: botInPlay,
                    spellboard: [],
                    hand: botHand,
                    // no charm die, so no Heart's Pull; no natural power die, so no dice power
                    dicepool: ['illusion', 'illusion', 'illusion', 'illusion']
                }
            });
        };

    describe('with a Quick Strike unit against a unit it destroys first', function () {
        // Light Swordsman (2/1, Quick Strike) deals its damage before Adaptodon (1/2) strikes
        // back, so attacking it is a free kill, not a trade
        beforeEach(setup(['adaptodon'], ['light-swordsman']));

        it('scores the attack as a kill the attacker survives', function () {
            this.aradelSummergaard.usedGuardThisRound = true;
            const player = this.player2.player;
            const planner = player.botController.turnPolicy.attackPlanner(player.profile);
            const attack = planner.unitAttacks([this.lightSwordsman])[0];

            // Adaptodon's value (attack 1 + life 2), the attacker unharmed, less a quarter of
            // the attacker's (2 + 1) for its exhaustion; counted as a trade, before Quick Strike
            // was read, it scored 1.26 without the exhaustion
            expect(attack.target).toBe(this.adaptodon);
            expect(attack.score).toBeCloseTo(3 - 3 / 4);
        });
    });

    describe('when its only blocker is all that stops a lethal attack', function () {
        // as in Durah's game 2: the bot has 3 life left, and its Iron Worker is the one unit
        // that can block the Hammer Knight; the exhausted Mist Spirit is a free kill
        const lowLife = function () {
            this.sariaGuideman.tokens.damage = this.sariaGuideman.life - 3;
            if (this.mistSpirit) {
                this.mistSpirit.exhaust();
            }

            this.aradelSummergaard.usedGuardThisRound = true;
        };

        describe('with the default profile', function () {
            beforeEach(setup(['hammer-knight', 'mist-spirit'], ['iron-worker']));

            it('does not attack, and keeps its blocker ready', function () {
                lowLife.call(this);
                this.player1.endTurn();
                expect(this.game.attackState).toBeFalsy();
                expect(this.ironWorker.exhausted).toBe(false);
            });
        });

        describe('with lethalOpen', function () {
            beforeEach(setup(['hammer-knight', 'mist-spirit'], ['iron-worker'], 'lethalOpen'));

            it('takes the free kill', function () {
                lowLife.call(this);
                this.player1.endTurn();
                expect(this.mistSpirit.location).toBe('archives');
                expect(this.ironWorker.exhausted).toBe(true);
            });
        });

        describe('when the attack wins the game', function () {
            // the Hammer Knight can block one attacker; the other deals Aradel's last 2 life
            beforeEach(setup(['hammer-knight'], ['iron-worker', 'frostback-bear']));

            it('attacks the phoenixborn with both units anyway', function () {
                lowLife.call(this);
                this.aradelSummergaard.tokens.damage = this.aradelSummergaard.life - 2;
                this.player1.endTurn();
                expect(this.game.attackState.target).toBe(this.aradelSummergaard);
                expect(this.ironWorker.isAttacker).toBe(true);
                expect(this.frostbackBear.isAttacker).toBe(true);
            });
        });
    });

    describe('with an astral die on one of two 1-life targets', function () {
        // the astral die prevents the first damage to its unit, so only the Fire Archer dies to
        // Mist Spirit's 1 attack (Durah's game 2: an Eagle Fledgling with an astral die)
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['fox-spirit', 'fire-archer'],
                    dicepool: ['astral', 'natural', 'charm', 'charm'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'saria-guideman',
                    inPlay: ['mist-spirit'],
                    spellboard: [],
                    dicepool: ['illusion', 'illusion', 'illusion', 'illusion']
                }
            });
            this.player1.attachDie(0, this.foxSpirit);
            this.foxSpirit.exhaust();
            this.fireArcher.exhaust();
            this.aradelSummergaard.usedGuardThisRound = true;
        });

        it('attacks the unit it can destroy', function () {
            this.player1.endTurn();
            // an exhausted target cannot counter, so the attack has resolved
            expect(this.fireArcher.location).toBe('discard');
            expect(this.foxSpirit.location).toBe('play area');
            expect(this.mistSpirit.exhausted).toBe(true);
        });
    });

    describe('against an exhausted Turtle Guard', function () {
        // Durah's game 3: Turtle Guard's Withdraw prevents all damage to it while it is
        // exhausted, but the bot attacked it with Cerulean Diver, then Glory Aspirant, as a free
        // kill of a 1-life unit, and lost the exhausted Diver to Cinder Spirit
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['turtle-guard'],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'saria-guideman',
                    inPlay: ['cerulean-diver'],
                    spellboard: [],
                    dicepool: ['illusion', 'illusion', 'illusion', 'illusion']
                }
            });
            this.turtleGuard.tokens.damage = 2;
            this.turtleGuard.exhaust();
            // Withdraw's condition is checked with the game state
            this.game.checkGameState(true);
            this.aradelSummergaard.usedGuardThisRound = true;
        });

        it('does not count the attack as a kill', function () {
            const player = this.player2.player;
            const planner = player.botController.turnPolicy.attackPlanner(player.profile);
            const attack = planner
                .unitAttacks([this.ceruleanDiver])
                .find((option) => option.target === this.turtleGuard);

            expect(planner.unitAttackKills(this.ceruleanDiver, this.turtleGuard)).toEqual([]);
            expect(attack ? attack.score : 0).not.toBeGreaterThan(0);
        });

        it('attacks the phoenixborn instead', function () {
            this.player1.endTurn();
            expect(this.aradelSummergaard.damage).toBe(1);
            expect(this.turtleGuard.damage).toBe(2);
        });
    });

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

    describe('choosing between units that differ only in their abilities', function () {
        // Mist Spirit and Frost Frog are both 1/1, and Frost Frog has an ability. Either
        // would chump block the 4-attack Gorrenrock Brawler, so attacking the phoenixborn only
        // kills a blocker. Aradel has guarded this round, so cannot guard the unit attacked
        // (exhaustionFree, as neither is worth exhausting the Brawler for while the other could
        // attack)
        describe('without unitAbilityValue', function () {
            beforeEach(
                setup(['mist-spirit', 'frost-frog'], ['gorrenrock-brawler'], 'exhaustionFree')
            );

            it('sees no difference and attacks the first', function () {
                this.aradelSummergaard.usedGuardThisRound = true;
                this.player1.endTurn();
                expect(this.game.attackState.target).toBe(this.mistSpirit);
            });
        });

        describe('with unitAbilityValue', function () {
            beforeEach(
                setup(['mist-spirit', 'frost-frog'], ['gorrenrock-brawler'], 'unitAbilities')
            );

            it('attacks the unit with an ability', function () {
                this.aradelSummergaard.usedGuardThisRound = true;
                this.player1.endTurn();
                expect(this.game.attackState.target).toBe(this.frostFrog);
            });
        });
    });

    describe('choosing between units whose only ability is spent when they enter play', function () {
        // Light Bringer's ability triggers as it enters play, and Swift Messenger's other one
        // only works from hand, so neither counts once they are in play
        beforeEach(
            setup(
                ['mist-spirit', 'light-bringer', 'swift-messenger'],
                ['gorrenrock-brawler'],
                'unitAbilities'
            )
        );

        it('counts no abilities for them and attacks the first', function () {
            expect(abilityCount(this.lightBringer)).toBe(0);
            expect(abilityCount(this.swiftMessenger)).toBe(0);
            this.aradelSummergaard.usedGuardThisRound = true;
            this.player1.endTurn();
            expect(this.game.attackState.target).toBe(this.mistSpirit);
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

    describe('when a blocker would survive without killing the attacker', function () {
        // Silver Snake (0/4 with no status tokens) can block Iron Worker (2/2) and take the 2
        // damage. Blocking stops 2 damage, but costs the snake 2 life and its exhaustion
        describe('without blockCost (attackFlat)', function () {
            beforeEach(setup(['silver-snake'], ['iron-worker'], 'attackFlat'));

            it('expects the block, and does not attack', function () {
                this.player1.endTurn();
                expect(this.game.attackState).toBeFalsy();
                expect(this.ironWorker.exhausted).toBe(false);
            });
        });

        describe('with blockCost (default)', function () {
            beforeEach(setup(['silver-snake'], ['iron-worker']));

            it('expects no block, and attacks the phoenixborn', function () {
                this.player1.endTurn();
                expect(this.game.attackState.target).toBe(this.aradelSummergaard);
            });
        });

        describe('with blockCost, when the attack would be lethal', function () {
            beforeEach(setup(['silver-snake'], ['iron-worker']));

            it('expects the block, and counts what blocking costs the snake', function () {
                const BotAttackPlanner = require('../../../server/game/solo/BotAttackPlanner');
                this.aradelSummergaard.tokens.damage = this.aradelSummergaard.life - 2;
                const planner = new BotAttackPlanner(this.player2.player, { blockCost: true });
                const result = planner.simulatePbAttack([this.ironWorker], [this.silverSnake]);
                expect(result.damage).toBe(0);
                // 2 damage taken, and a quarter of the 2 value it has left, for its exhaustion
                expect(result.harmed).toBeCloseTo(2.5);
            });
        });
    });

    describe('with an ally it could play instead', function () {
        const setupWithAlly = (botProfile) =>
            setup([], ['hammer-knight', 'iron-worker'], botProfile, ['blackcloud-ninja']);

        describe('without attackWeight (attackLate)', function () {
            beforeEach(setupWithAlly('attackLate'));

            it('plays the ally, which uses its main action, and does not attack', function () {
                this.player1.endTurn();
                expect(this.blackcloudNinja.location).toBe('play area');
                expect(this.aradelSummergaard.damage).toBe(0);
            });
        });

        describe('with attackWeight (default)', function () {
            beforeEach(setupWithAlly('default'));

            it('attacks first, when the attack scores more than the ally', function () {
                this.player1.endTurn();
                expect(this.aradelSummergaard.damage).toBe(5);
                expect(this.blackcloudNinja.location).toBe('hand');
            });
        });
    });

    describe('with a free kill and an ally it could play instead', function () {
        // Iron Worker (2/2) kills the exhausted Mist Spirit (1/1) unharmed, or Aradel guards
        // it and deals no damage back. Gorrenrock Brawler would block a phoenixborn attack.
        // The unit attack scores less than the ally, Dreamlock Mage (2/3; a 1/1 Blackcloud
        // Ninja scores less than the kill, now that every unit's keyword abilities no longer
        // count as its own)
        const setupFreeKill = (botProfile) =>
            function () {
                setup(['mist-spirit', 'gorrenrock-brawler'], ['iron-worker'], botProfile, [
                    'dreamlock-mage'
                ]).call(this);
                this.mistSpirit.exhaust();
            };

        describe('with the default profile', function () {
            beforeEach(setupFreeKill('default'));

            it('plays the ally, and does not attack', function () {
                this.player1.endTurn();
                expect(this.dreamlockMage.location).toBe('play area');
                expect(this.game.attackState).toBeFalsy();
            });
        });

        describe('with freeAttacks', function () {
            beforeEach(setupFreeKill('freeAttacks'));

            it('attacks the unit first, and keeps the ally in hand', function () {
                this.player1.endTurn();
                expect(this.game.attackState.target).toBe(this.mistSpirit);
                expect(this.dreamlockMage.location).toBe('hand');
            });

            it('takes no attack that would damage the attacker', function () {
                const BotAttackPlanner = require('../../../server/game/solo/BotAttackPlanner');
                this.mistSpirit.ready();
                this.aradelSummergaard.usedGuardThisRound = true;
                const planner = new BotAttackPlanner(this.player2.player, {
                    pbDamageByLife: true,
                    blockCost: true
                });
                expect(planner.chooseFreeAttack(true)).toBe(null);
                expect(planner.chooseFreeAttack('survives').target).toBe(this.mistSpirit);
            });
        });
    });
});

describe('BotAttackPlanner with pbDamageByLife', function () {
    const BotAttackPlanner = require('../../../server/game/solo/BotAttackPlanner');
    const { lifeValue } = require('../../../server/game/solo/BotEvaluation');
    const { remainingLife } = require('../../../server/game/solo/BotCombat');

    beforeEach(function () {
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
                phoenixborn: 'saria-guideman',
                inPlay: ['hammer-knight'],
                spellboard: [],
                dicepool: ['illusion', 'illusion', 'illusion', 'illusion']
            }
        });
        this.bot = this.player2.player;
        this.pbScore = (weights) =>
            new BotAttackPlanner(this.bot, weights)
                .pbAttacks([this.hammerKnight])
                .find((a) => a.target === this.aradelSummergaard).score;
    });

    it('scores each damage as 1 without it', function () {
        this.aradelSummergaard.tokens.damage = 10;
        expect(this.pbScore({})).toBe(3);
    });

    it('scores damage by the life points it takes', function () {
        this.aradelSummergaard.tokens.damage = 10;
        const life = remainingLife(this.aradelSummergaard);
        expect(this.pbScore({ pbDamageByLife: true })).toBeCloseTo(
            lifeValue(life) - lifeValue(life - 3)
        );
    });

    it('scores the same damage higher when the phoenixborn is lower', function () {
        this.aradelSummergaard.tokens.damage = 4;
        const high = this.pbScore({ pbDamageByLife: true });
        this.aradelSummergaard.tokens.damage = 12;
        const low = this.pbScore({ pbDamageByLife: true });
        expect(high).toBeGreaterThan(3);
        expect(low).toBeGreaterThan(high);
    });
});

describe('BotAttackPlanner with attackerExhaustion', function () {
    const BotAttackPlanner = require('../../../server/game/solo/BotAttackPlanner');
    const { unitValue } = require('../../../server/game/solo/BotCombat');

    beforeEach(function () {
        this.setupTest({
            mode: 'bot',
            allowSetup: true,
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['silver-snake'],
                dicepool: ['natural', 'natural', 'charm', 'charm'],
                spellboard: []
            },
            player2: {
                dummy: true,
                bot: true,
                phoenixborn: 'saria-guideman',
                inPlay: ['hammer-knight', 'iron-worker'],
                spellboard: [],
                dicepool: ['illusion', 'illusion', 'illusion', 'illusion']
            }
        });
        this.planner = (attackerExhaustion) =>
            new BotAttackPlanner(this.player2.player, {
                pbDamageByLife: true,
                blockCost: true,
                attackerExhaustion
            });
    });

    it('counts a quarter of an unblocked attacker for its exhaustion', function () {
        const result = this.planner(true).simulatePbAttack([this.hammerKnight], []);
        expect(result.spent).toBeCloseTo(unitValue(this.hammerKnight) / 4);
        expect(this.planner(false).simulatePbAttack([this.hammerKnight], []).spent).toBe(0);
    });

    it('lowers the phoenixborn attack by that much', function () {
        const score = (on) =>
            this.planner(on)
                .pbAttacks([this.hammerKnight])
                .find((a) => a.attackers.length === 1).score;
        expect(score(false) - score(true)).toBeCloseTo(unitValue(this.hammerKnight) / 4);
    });

    it('counts a blocked attacker that survives, after the damage dealt back', function () {
        // Silver Snake has no status tokens, so 0 attack: Iron Worker takes nothing back
        this.aradelSummergaard.tokens.damage = this.aradelSummergaard.life - 2;
        const result = this.planner(true).simulatePbAttack([this.ironWorker], [this.silverSnake]);
        expect(result.damage).toBe(0);
        expect(result.spent).toBeCloseTo(unitValue(this.ironWorker) / 4);
    });

    describe('in a unit attack that kills nothing', function () {
        it('scores 0 without it', function () {
            expect(this.planner(false).scoreUnitAttack(this.hammerKnight, this.silverSnake)).toBe(
                0
            );
        });

        it('counts the damage and exhaustion of the target against those of the attacker', function () {
            const taken = this.hammerKnight.attack;
            const snakeCost = taken + (unitValue(this.silverSnake) - taken) / 4;
            expect(
                this.planner(true).scoreUnitAttack(this.hammerKnight, this.silverSnake)
            ).toBeCloseTo(snakeCost - unitValue(this.hammerKnight) / 4);
        });

        it('counts only the damage to an exhausted target, which deals none back', function () {
            this.silverSnake.exhaust();
            expect(
                this.planner(true).scoreUnitAttack(this.hammerKnight, this.silverSnake)
            ).toBeCloseTo(this.hammerKnight.attack - unitValue(this.hammerKnight) / 4);
        });
    });
});

// Schmendrix's game of 27 December 2026: the bot swung all four of its units at a phoenixborn it
// could not kill, against two ready units and nine dice, with a Frostback Bear to summon
describe('Bot with a wide attack that is not lethal', function () {
    const setup = (botProfile) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'tash-cantasita',
                    inPlay: ['cloudburst-gryphon', 'jungle-forager', 'light-swordsman'],
                    hand: ['crystal-armor', 'pride'],
                    dicepool: ['natural', 'natural', 'time', 'time', 'divine', 'divine'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile,
                    phoenixborn: 'fiona-mercywind',
                    inPlay: ['essence-druid', 'mind-fog-owl', 'salamander-monk', 'essence-druid'],
                    spellboard: ['summon-frostback-bear'],
                    hand: [],
                    // enough for the summon after a natural dice power
                    dicepool: ['natural', 'natural', 'natural', 'charm', 'charm', 'sympathy'],
                    archives: ['frostback-bear', 'salamander-monk-spirit']
                }
            });
            // the alterations the Forager had in the game
            this.player1.attachUpgrade(this.crystalArmor, this.jungleForager);
            this.player1.attachUpgrade(this.pride, this.jungleForager);
            this.tashCantasita.tokens.damage = 5;
            this.fionaMercywind.tokens.damage = 7;
            this.lightSwordsman.exhaust();
        };

    describe('with exhaustionFree', function () {
        beforeEach(setup('exhaustionFree'));

        it('attacks with everything', function () {
            this.player1.player.actions.main = false;
            this.player1.endTurn();
            expect(this.game.attackState.battles.length).toBe(4);
        });
    });

    describe('with default', function () {
        beforeEach(setup('default'));

        const expectBoardKept = function () {
            expect(this.game.attackState).toBeFalsy();
            expect(this.summonFrostbackBear.exhausted).toBe(true);
            expect(this.player2.player.unitsInPlay.every((u) => !u.exhausted)).toBe(true);
        };

        it('builds its board and keeps its units ready', function () {
            // the player had just attacked, so ending the turn is not a pass
            this.player1.player.actions.main = false;
            this.player1.endTurn();
            expectBoardKept.call(this);
        });

        it('does the same after the player passes, who would have another turn', function () {
            // passes, with its main action unused
            this.player1.endTurn();
            expectBoardKept.call(this);
        });
    });
});

describe("BotAttackPlanner with attackerExhaustion 'blocks'", function () {
    const BotAttackPlanner = require('../../../server/game/solo/BotAttackPlanner');
    const { unitValue } = require('../../../server/game/solo/BotCombat');

    beforeEach(function () {
        this.setupTest({
            mode: 'bot',
            allowSetup: true,
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['iron-worker'],
                dicepool: ['natural', 'natural', 'charm', 'charm'],
                spellboard: []
            },
            player2: {
                dummy: true,
                bot: true,
                phoenixborn: 'saria-guideman',
                inPlay: ['hammer-knight'],
                spellboard: [],
                dicepool: ['illusion', 'illusion', 'illusion', 'illusion']
            }
        });
        this.spent = () =>
            new BotAttackPlanner(this.player2.player, {
                attackerExhaustion: 'blocks'
            }).simulatePbAttack([this.hammerKnight], []).spent;
    });

    it('counts the exhaustion while the opponent can still attack', function () {
        expect(this.spent()).toBeCloseTo(unitValue(this.hammerKnight) / 4);
    });

    it('counts it when the opponent has passed, as the attack gives it another turn', function () {
        this.player1.player.passedMain = true;
        expect(this.spent()).toBeCloseTo(unitValue(this.hammerKnight) / 4);
    });

    it('does not count it when the opponent has no unit that could attack', function () {
        this.ironWorker.exhaust();
        expect(this.spent()).toBe(0);
    });
});
