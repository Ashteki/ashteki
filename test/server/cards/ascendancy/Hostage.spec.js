describe('Hostage', function () {
    describe('discard', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    phoenixborn: 'tash-cantasita',
                    inPlay: ['bastion-badger', 'mist-spirit'],
                    spellboard: ['summon-butterfly-monk'],
                    dicepool: ['charm', 'divine', 'illusion'],
                    hand: ['hostage', 'summon-gilder']
                },
                player2: {
                    phoenixborn: 'coal-roarkwin',
                    inPlay: ['anchornaut', 'iron-worker', 'flute-mage', 'hammer-knight'],
                    spellboard: [],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    hand: ['purge', 'mist-typhoon']
                }
            });
        });

        it('pay ransom card to discard and opponent draws a card', function () {
            this.player1.attachUpgrade(this.hostage, this.ironWorker);
            expect(this.ironWorker.exhausted).toBe(true);

            this.player1.endTurn();
            expect(this.player1.hand.length).toBe(1);
            this.player2.useCardAbility(this.hostage, 'Ransom');
            this.player2.clickCard(this.purge);
            expect(this.purge.location).toBe('discard');
            expect(this.player2).toHaveDefaultPrompt();
            expect(this.player1.hand.length).toBe(2);
        });

        it('can only be attached to a unit an opponent controls', function () {
            this.player1.play(this.hostage);
            expect(this.player1).toBeAbleToSelect(this.ironWorker);
            expect(this.player1).not.toBeAbleToSelect(this.bastionBadger);
            expect(this.player1).not.toBeAbleToSelect(this.mistSpirit);

            this.player1.clickCard(this.ironWorker);
            expect(this.ironWorker.upgrades).toContain(this.hostage);
        });

        it('reduces the recover value of its unit by 2 until it is discarded', function () {
            expect(this.hammerKnight.recover).toBe(2);
            this.player1.attachUpgrade(this.hostage, this.hammerKnight);
            expect(this.hammerKnight.recover).toBe(0);

            this.player1.endTurn();
            this.player2.useCardAbility(this.hostage, 'Ransom');
            this.player2.clickCard(this.purge);
            expect(this.hammerKnight.recover).toBe(2);
        });

        it('does not reduce a recover value below 0', function () {
            expect(this.ironWorker.recover).toBe(1);
            this.player1.attachUpgrade(this.hostage, this.ironWorker);
            expect(this.ironWorker.recover).toBe(0);
        });
    });
});
