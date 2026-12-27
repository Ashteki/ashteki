const Dice = require('../../../server/game/dice');

describe('Indiri Aldair ready spell', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'dragonborn',
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['blue-jaguar'],
                dicepool: ['natural', 'natural', 'charm', 'charm']
            },
            player2: {
                dummy: true,
                phoenixborn: 'indiri-aldair',
                behaviour: 'scatha-behaviour',
                ultimate: 'indiri-ultimate',
                spellboard: [],
                inPlay: [],
                dicepool: ['dragon', 'dragon', 'dragon', 'dragon', 'dragon'],
                threatZone: ['hunting-instincts']
            }
        });

        // the behaviour roll is a basic die turning to its class side: activate the ready spell
        spyOn(Dice, 'getRandomInt').and.returnValue(1);

        this.activate = (phase, basicDice) => {
            this.player2.player.chimeraPhase = phase;
            this.player2.player.dice.forEach((die, i) => {
                // the roll takes one of the basic dice before the ready spell is used
                die.level = i <= basicDice ? 'basic' : 'power';
            });
            // passing would raise a dragon die too
            this.player1.actions.main = false;
            this.player1.endTurn();
            this.player1.clickPrompt('Ok');
        };
        this.countDice = (level) =>
            this.player2.player.dice.filter((die) => die.level === level).length;
    });

    it('phase 1 raises 1 basic dragon die', function () {
        this.activate(1, 3);

        expect(this.countDice('basic')).toBe(2);
        expect(this.indiriAldair.status).toBe(0);
    });

    it('phase 3 raises 2 basic dragon dice', function () {
        this.activate(3, 3);

        expect(this.countDice('basic')).toBe(1);
        expect(this.indiriAldair.status).toBe(0);
    });

    it('phase 3 raising the last 2 basic dice resets the dice and adds 1 status token', function () {
        this.activate(3, 2);

        expect(this.countDice('basic')).toBe(5);
        expect(this.indiriAldair.status).toBe(1);
    });

    it('phase 3 carries the second raise over when the first one resets the dice', function () {
        this.activate(3, 1);

        expect(this.countDice('class')).toBe(1);
        expect(this.countDice('basic')).toBe(4);
        expect(this.indiriAldair.status).toBe(1);
        expect(this.huntingInstincts.facedown).toBe(false);
        expect(this.player1).toHaveDefaultPrompt();
    });
});
