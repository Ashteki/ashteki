const Dice = require('../../../../server/game/dice');

describe('Paradox aspect', function () {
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
                inPlay: ['paradox'],
                spellboard: [],
                threatZone: ['rampage'],
                dicepool: ['rage', 'rage', 'rage', 'rage', 'rage'],
                archives: ['red-feather', 'red-feather', 'red-feather']
            }
        });
    });

    beforeEach(function () {
        spyOn(Dice, 'd12Roll').and.returnValue(1);
        this.paradox.tokens.status = 2;
    });

    it('opponent discards 1 of their top 2 cards and the other goes to the bottom', function () {
        const [first, second, third] = this.player1.player.deck;
        this.player1.endTurn();

        expect(this.player1).toHavePrompt('Choose a card to discard');
        this.player1.clickPrompt(second.name);

        expect(this.paradox.status).toBe(1);
        expect(second.location).toBe('discard');
        expect(this.player1.player.deck.length).toBe(2);
        expect(this.player1.player.deck[0]).toBe(third);
        expect(this.player1.player.deck[1]).toBe(first);
    });

    it('discards a single remaining card without asking', function () {
        const card = this.player1.player.deck[0];
        this.player1.player.deck.slice(1).forEach((c) => this.player1.moveCard(c, 'discard'));
        this.player1.endTurn();
        this.player1.clickOk(); // behaviour roll

        expect(card.location).toBe('discard');
        expect(this.player1.player.deck.length).toBe(0);
        expect(this.player1).toHaveDefaultPrompt();
    });

    it('does nothing to an empty draw pile', function () {
        this.player1.player.deck.slice().forEach((c) => this.player1.moveCard(c, 'discard'));
        this.player1.endTurn();
        this.player1.clickOk();

        expect(this.player1).toHaveDefaultPrompt();
    });
});
