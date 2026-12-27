const Dice = require('../../../../server/game/dice');

describe('Blazing Speed aspect', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'chimera',
            player1: {
                phoenixborn: 'coal-roarkwin',
                inPlay: ['anchornaut', 'hammer-knight'],
                spellboard: [],
                dicepool: ['natural', 'natural', 'charm', 'charm', 'sympathy', 'sympathy'],
                deck: ['purge', 'freezing-blast', 'molten-gold'],
                hand: ['summon-iron-rhino']
            },
            player2: {
                dummy: true,
                phoenixborn: 'end-of-argaia',
                behaviour: 'argaia-behaviour',
                ultimate: 'argaia-ultimate',
                inPlay: [],
                spellboard: [],
                threatZone: ['blazing-speed', 'red-gifts'],
                dicepool: ['rage', 'rage', 'rage', 'rage', 'rage'],
                archives: ['red-feather', 'red-feather', 'red-feather']
            }
        });
    });

    beforeEach(function () {
        spyOn(Dice, 'd12Roll').and.returnValue(1); // reveal
    });

    it('gives the Chimera a second turn, then the opponent takes theirs', function () {
        this.player1.actions.main = false; // not a pass
        this.player1.endTurn();
        this.player1.clickOk(); // first behaviour roll
        expect(this.blazingSpeed.facedown).toBe(false);
        expect(this.redGifts.facedown).toBe(true);

        this.player1.clickOk(); // second
        expect(this.redGifts.facedown).toBe(false);
        expect(this.player2.player.turn).toBe(2);
        expect(this.player2.player.extraTurns).toBe(0);
        expect(this.player1).toHaveDefaultPrompt();
        expect(this.game.round).toBe(1);

        // then turns alternate as usual
        this.player1.actions.main = false;
        this.player1.endTurn();
        expect(this.blazingSpeed.isAttacker).toBe(true);
        expect(this.player2.player.turn).toBe(3);
    });

    it('a second Blazing Speed in the extra turn gives another', function () {
        this.player2.player.moveCard(this.redGifts, 'discard');
        const other = this.player2.player.deck[0];
        const copy = new this.blazingSpeed.constructor(
            this.player2.player,
            this.blazingSpeed.cardData
        );
        copy.setupAbilities?.();
        this.game.allCards.push(copy);
        copy.location = 'deck';
        this.player2.player.deck.push(copy);
        this.player2.player.moveCard(copy, 'play area', { facedown: true });
        this.player2.player.moveCard(other, 'play area', { facedown: true });

        this.player1.endTurn();
        this.player1.clickOk();
        this.player1.clickOk();
        this.player1.clickOk();

        expect(this.player2.player.turn).toBe(3);
        expect(this.player2.threatZone.length).toBe(0);
        expect(this.player1).toHaveDefaultPrompt();
    });

    it('a pass before the extra turn no longer counts towards ending the round', function () {
        this.player2.player.moveCard(this.redGifts, 'discard');
        this.player1.endTurn(); // passes
        this.blazingSpeed.tokens.exhaustion = 1; // so the extra turn is a pass
        this.player1.clickOk();

        expect(this.player2.player.turn).toBe(2);
        expect(this.player2.player.passedMain).toBe(true);
        expect(this.player1).toHaveDefaultPrompt();
        expect(this.game.round).toBe(1);

        // now both have passed in a row
        this.player1.endTurn();
        expect(this.player1).toHavePrompt('Select dice to keep');
    });
});
