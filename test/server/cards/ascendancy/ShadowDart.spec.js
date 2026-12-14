describe('Shadow Dart', function () {
    describe('on attack', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    phoenixborn: 'tash-cantasita',
                    inPlay: ['shadow-dart', 'mist-spirit'],
                    spellboard: ['summon-butterfly-monk'],
                    dicepool: ['charm', 'divine'],
                    hand: ['lethal-blade']
                },
                player2: {
                    phoenixborn: 'coal-roarkwin',
                    inPlay: [
                        'anchornaut',
                        'iron-worker',
                        'gilder',
                        'biter',
                        'essence-druid',
                        'butterfly-monk'
                    ],
                    spellboard: [],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    hand: ['anchornaut']
                }
            });
        });

        it('cannot be blocked by units with attack greater than dart', function () {
            this.player1.clickPrompt('Attack');
            this.player1.clickCard(this.coalRoarkwin); // pb target
            this.player1.clickCard(this.shadowDart); // single attacker
            this.player1.clickDone();
            expect(this.player2).not.toBeAbleToSelect(this.ironWorker);
            expect(this.player2).toBeAbleToSelect(this.anchornaut);
            this.player2.clickCard(this.ironWorker);
            this.player2.clickCard(this.shadowDart);
            this.player2.clickDone();
            expect(this.coalRoarkwin.damage).toBe(1); // no block
        });

        it('can be blocked by units with attack less than dart', function () {
            this.player1.clickPrompt('Attack');
            this.player1.clickCard(this.coalRoarkwin); // pb target
            this.player1.clickCard(this.shadowDart); // single attacker
            this.player1.clickDone();
            this.player2.clickCard(this.anchornaut);
            this.player2.clickCard(this.shadowDart);
            this.player2.clickDone();
            expect(this.coalRoarkwin.damage).toBe(0); // blocked
            expect(this.anchornaut.location).toBe('discard');
        });

        it('cannot be guarded by units with attack greater than dart', function () {
            this.player1.clickPrompt('Attack');
            this.player1.clickCard(this.anchornaut); // pb target
            this.player1.clickCard(this.shadowDart); // single attacker
            this.player2.clickCard(this.biter);

            expect(this.anchornaut.location).toBe('play area'); // blocked
            expect(this.player1).not.toHaveDefaultPrompt();
            this.player2.clickDone();
            this.player2.clickNo(); // counter
            expect(this.anchornaut.location).toBe('discard');
            expect(this.player1).toHaveDefaultPrompt();
        });

        it('lethal blade does not let units with attack 2 or 3 block an attack on a pb', function () {
            this.player1.attachUpgrade(this.lethalBlade, this.shadowDart);

            this.player1.clickPrompt('Attack');
            this.player1.clickCard(this.coalRoarkwin); // pb target
            this.player1.clickCard(this.shadowDart); // single attacker
            this.player1.clickDone();
            expect(this.player2).not.toBeAbleToSelect(this.ironWorker);
            expect(this.player2).toBeAbleToSelect(this.anchornaut);
            this.player2.clickCard(this.ironWorker);
            this.player2.clickCard(this.shadowDart);
            this.player2.clickDone();
            expect(this.coalRoarkwin.damage).toBe(3); // unblocked, with lethal blade
        });

        it('tame does not stop units guarding before the dart is in battle', function () {
            this.player1.clickPrompt('Attack');
            this.player1.clickCard(this.essenceDruid); // target with tame 2
            this.player1.clickCard(this.shadowDart); // single attacker
            expect(this.shadowDart.attack).toBe(1);
            expect(this.player2).toBeAbleToSelect(this.butterflyMonk); // unit guard, attack 1
            this.player2.clickCard(this.butterflyMonk); // guard
            expect(this.butterflyMonk.isDefender).toBe(true);
            expect(this.essenceDruid.damage).toBe(0);
        });

        it('can be guarded by units with attack less than dart', function () {
            this.player1.clickPrompt('Attack');
            this.player1.clickCard(this.anchornaut); // pb target
            this.player1.clickCard(this.shadowDart); // single attacker
            this.player2.clickCard(this.gilder);
            expect(this.anchornaut.location).toBe('play area'); // blocked
            expect(this.gilder.damage).toBe(1);
            expect(this.player1).toHaveDefaultPrompt();
        });
    });
});
