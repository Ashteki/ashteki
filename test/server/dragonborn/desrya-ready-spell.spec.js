const Dice = require('../../../server/game/dice');

describe('Desrya ready spell', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'dragonborn',
            player1: {
                phoenixborn: 'coal-roarkwin',
                inPlay: ['hammer-knight', 'iron-worker', 'anchornaut'],
                spellboard: ['summon-blood-puppet', 'summon-butterfly-monk'],
                dicepool: ['natural', 'natural', 'charm', 'charm']
            },
            player2: {
                dummy: true,
                phoenixborn: 'desrya',
                behaviour: 'scatha-behaviour',
                ultimate: 'desrya-ultimate',
                spellboard: [],
                inPlay: [],
                dicepool: ['dragon', 'dragon', 'dragon', 'dragon', 'dragon'],
                threatZone: ['requiem'],
                archives: ['blindside', 'lull', 'wane']
            }
        });

        this.emptyBattlefield = () =>
            this.player1.player.unitsInPlay.forEach((c) => this.player1.moveCard(c, 'discard'));
        this.emptySpellboard = () =>
            this.player1.player.spellboard.forEach((c) => this.player1.moveCard(c, 'discard'));
    });

    describe('when activated', function () {
        beforeEach(function () {
            // a basic die turning to its class side: activate the ready spell
            spyOn(Dice, 'getRandomInt').and.returnValue(1);
            this.activate = (phase) => {
                this.player2.player.chimeraPhase = phase;
                this.player1.actions.main = false;
                this.player1.endTurn();
                this.player1.clickOk();
            };
            this.levels = () => this.player1.dicepool.map((d) => d.level);
        });

        it('phase 1 lowers 1 die', function () {
            this.activate(1);
            this.player1.clickDie(0);

            expect(this.levels()).toEqual(['class', 'power', 'power', 'power']);
            expect(this.player1).toHaveDefaultPrompt();
        });

        for (const phase of [2, 3]) {
            it(`phase ${phase} lowers 2 dice`, function () {
                this.activate(phase);
                expect(this.player1).toHavePrompt('Choose 2 dice to lower');
                this.player1.clickDie(0);
                this.player1.clickDie(1);
                this.player1.clickDone();

                expect(this.levels()).toEqual(['class', 'class', 'power', 'power']);
                expect(this.player1).toHaveDefaultPrompt();
            });
        }

        it('asks for 1 die when that is all there is to lower', function () {
            [0, 1, 2].forEach((i) => (this.player1.dicepool[i].level = 'basic'));
            this.activate(2);
            expect(this.player1).toHavePrompt('Choose a die to lower');
            this.player1.clickDie(3);

            expect(this.levels()).toEqual(['basic', 'basic', 'basic', 'class']);
            expect(this.player1).toHaveDefaultPrompt();
        });

        it('does nothing without a die to lower', function () {
            this.player1.dicepool.forEach((d) => (d.level = 'basic'));
            this.activate(2);

            expect(this.requiem.facedown).toBe(false);
            expect(this.player1).toHaveDefaultPrompt();
        });
    });

    describe('progress ability', function () {
        beforeEach(function () {
            this.progress = (phase) => {
                this.player2.player.chimeraPhase = phase;
                this.player2.player.triggerProgressAbility();
                this.game.continue();
                this.player1.clickOk();
            };
        });

        it('phase 1 exhausts the leftmost and rightmost units', function () {
            this.progress(1);

            expect(this.hammerKnight.exhaustion).toBe(1);
            expect(this.ironWorker.exhaustion).toBe(0);
            expect(this.anchornaut.exhaustion).toBe(1);
        });

        it('phase 1 puts both tokens on a lone unit', function () {
            this.player1.moveCard(this.ironWorker, 'discard');
            this.player1.moveCard(this.anchornaut, 'discard');
            this.progress(1);

            expect(this.hammerKnight.exhaustion).toBe(2);
        });

        it('phase 1 does nothing without units', function () {
            this.emptyBattlefield();
            this.progress(1);

            expect(this.player1).toHaveDefaultPrompt();
        });

        it('phase 2 deals 2 damage to all units, then a ready spell is shuffled in', function () {
            this.progress(2);
            this.player1.clickCard(this.anchornaut);
            this.player1.clickCard(this.ironWorker);
            this.player1.clickCard(this.hammerKnight);

            expect(this.hammerKnight.damage).toBe(2);
            expect(this.ironWorker.location).toBe('discard');
            expect(this.anchornaut.location).toBe('discard');

            expect(this.player1).toHavePrompt(
                'Choose a ready spell to shuffle into your draw pile'
            );
            this.player1.clickCard(this.summonBloodPuppet);
            expect(this.summonBloodPuppet.location).toBe('deck');
            expect(this.summonButterflyMonk.location).toBe('spellboard');
            expect(this.player1).toHaveDefaultPrompt();
        });

        it('phase 2 still takes a ready spell without units', function () {
            this.emptyBattlefield();
            this.progress(2);
            this.player1.clickCard(this.summonBloodPuppet);

            expect(this.summonBloodPuppet.location).toBe('deck');
            expect(this.player1).toHaveDefaultPrompt();
        });

        it('phase 2 without units or ready spells', function () {
            this.emptyBattlefield();
            this.emptySpellboard();
            this.progress(2);

            expect(this.player1).toHaveDefaultPrompt();
        });

        it('phase 3 discards a ready spell and deals damage for her status tokens', function () {
            this.desrya.tokens.status = 3;
            this.progress(3);
            expect(this.player1).toHavePrompt('Choose a ready spell to discard');
            this.player1.clickCard(this.summonBloodPuppet);

            expect(this.summonBloodPuppet.location).toBe('discard');
            expect(this.coalRoarkwin.damage).toBe(3);
            expect(this.desrya.status).toBe(3);
            expect(this.player1).toHaveDefaultPrompt();
        });

        it('phase 3 deals the damage without a ready spell to discard', function () {
            this.emptySpellboard();
            this.desrya.tokens.status = 2;
            this.progress(3);

            expect(this.coalRoarkwin.damage).toBe(2);
            expect(this.player1).toHaveDefaultPrompt();
        });

        it('phase 3 deals no damage without status tokens', function () {
            this.progress(3);
            this.player1.clickCard(this.summonBloodPuppet);

            expect(this.coalRoarkwin.damage).toBe(0);
            expect(this.player1).toHaveDefaultPrompt();
        });
    });
});
