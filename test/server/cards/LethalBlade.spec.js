const Dice = require('../../../server/game/dice');

describe('Lethal Blade', function () {
    describe('attack buff', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    phoenixborn: 'tash-cantasita',
                    inPlay: ['bastion-badger', 'mist-spirit'],
                    spellboard: ['summon-butterfly-monk'],
                    dicepool: ['charm', 'divine'],
                    hand: ['lethal-blade']
                },
                player2: {
                    phoenixborn: 'coal-roarkwin',
                    inPlay: ['anchornaut', 'iron-worker', 'flute-mage'],
                    spellboard: [],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    hand: ['anchornaut']
                }
            });
        });

        it('increase attached unit attack when in battle with pb', function () {
            this.player1.attachUpgrade(this.lethalBlade, this.mistSpirit);

            expect(this.mistSpirit.attack).toBe(1);
            this.player1.clickPrompt('Attack');
            this.player1.clickCard(this.coalRoarkwin); // pb target
            this.player1.clickCard(this.mistSpirit); // single attacker
            this.player1.clickDone();
            this.player2.clickDone(); // no blockers
            expect(this.coalRoarkwin.damage).toBe(3);
        });

        it('no increase when in battle with a unit', function () {
            this.player1.attachUpgrade(this.lethalBlade, this.mistSpirit);

            expect(this.mistSpirit.attack).toBe(1);
            this.player1.clickPrompt('Attack');
            this.player1.clickCard(this.ironWorker); // unit target
            this.player1.clickCard(this.mistSpirit); // single attacker
            this.player2.clickDone(); // no guard
            this.player2.clickNo();
            expect(this.ironWorker.damage).toBe(1);
        });

        it('no increase when pb attack is blocked by a unit', function () {
            this.player1.attachUpgrade(this.lethalBlade, this.mistSpirit);

            this.player1.clickPrompt('Attack');
            this.player1.clickCard(this.coalRoarkwin); // pb target
            this.player1.clickCard(this.mistSpirit); // single attacker
            this.player1.clickDone();
            this.player2.clickCard(this.ironWorker); // block
            this.player2.clickCard(this.mistSpirit);
            this.player2.clickDone();
            expect(this.ironWorker.damage).toBe(1);
            expect(this.coalRoarkwin.damage).toBe(0);
        });
    });

    describe('vs chimera', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'chimera',
                player1: {
                    phoenixborn: 'coal-roarkwin',
                    inPlay: ['mist-spirit'],
                    spellboard: [],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    hand: ['lethal-blade']
                },
                player2: {
                    dummy: true,
                    phoenixborn: 'corpse-of-viros',
                    behaviour: 'viros-behaviour',
                    ultimate: 'viros-ultimate',
                    inPlay: ['rampage'],
                    spellboard: [],
                    threatZone: ['hunting-instincts'],
                    dicepool: ['rage', 'rage', 'rage', 'rage', 'rage']
                }
            });
        });

        it('increase attached unit attack when the chimera guards', function () {
            spyOn(Dice, 'd12Roll').and.returnValue(9); // chimera guards
            this.player1.attachUpgrade(this.lethalBlade, this.mistSpirit);

            this.player1.clickAttack(this.rampage);
            this.player1.clickCard(this.mistSpirit);
            this.player1.clickPrompt('Ok'); // guard roll alert

            expect(this.rampage.damage).toBe(0);
            expect(this.corpseOfViros.damage).toBe(3);
        });

        it('no increase when attacking an aspect that is not guarded', function () {
            spyOn(Dice, 'd12Roll').and.returnValue(1); // no guard
            this.player1.attachUpgrade(this.lethalBlade, this.mistSpirit);

            this.player1.clickAttack(this.rampage);
            this.player1.clickCard(this.mistSpirit);
            this.player1.clickPrompt('Ok'); // guard roll alert

            expect(this.rampage.damage).toBe(1);
            expect(this.corpseOfViros.damage).toBe(0);
        });
    });
});
