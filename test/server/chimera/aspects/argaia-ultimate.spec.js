const Dice = require('../../../../server/game/dice');

describe('End of Argaia ultimate', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'chimera',
            player1: {
                phoenixborn: 'coal-roarkwin',
                inPlay: ['anchornaut', 'hammer-knight'],
                spellboard: ['summon-gilder', 'summon-butterfly-monk'],
                dicepool: ['natural', 'natural', 'charm', 'charm', 'sympathy', 'sympathy'],
                deck: ['purge', 'freezing-blast', 'molten-gold'],
                hand: ['summon-iron-rhino']
            },
            player2: {
                dummy: true,
                phoenixborn: 'end-of-argaia',
                behaviour: 'argaia-behaviour',
                ultimate: 'argaia-ultimate',
                inPlay: ['paradox', 'ignition'],
                deck: Array(8).fill('rampage'),
                spellboard: [],
                threatZone: ['rampage'],
                dicepool: ['rage', 'rage', 'rage', 'rage', 'rage'],
                archives: [...Array(4).fill('red-feather'), 'affront-to-the-phoenix']
            }
        });
    });

    beforeEach(function () {
        spyOn(Dice, 'd12Roll').and.returnValue(12); // Red Rains, then reveal
        this.player2.phoenixborn.tokens.redRains = 2;
    });

    it('phase 1: removes the leftmost unit and gives the leftmost aspect a Red Feather', function () {
        this.player1.endTurn();
        this.player1.clickOk();

        expect(this.anchornaut.location).toBe('purged');
        expect(this.hammerKnight.location).toBe('play area');
        expect(this.paradox.upgrades.length).toBe(1);
        expect(this.ignition.upgrades.length).toBe(0);
        expect(this.player2.phoenixborn.redRains).toBe(0);
        expect(this.player2.player.chimeraPhase).toBe(2);
        expect(this.player1).toHaveDefaultPrompt();
    });

    it('phase 1: still gives the Red Feather when the opponent has no units', function () {
        this.player1.player.moveCard(this.anchornaut, 'discard');
        this.player1.player.moveCard(this.hammerKnight, 'discard');
        this.player1.endTurn();
        this.player1.clickOk();

        expect(this.paradox.upgrades.length).toBe(1);
        expect(this.player1).toHaveDefaultPrompt();
    });

    it('phase 2: also removes a ready spell of their choice', function () {
        this.player2.player.chimeraPhase = 2;
        this.player1.endTurn();
        this.player1.clickOk();

        expect(this.anchornaut.location).toBe('purged');
        expect(this.player1).toHavePrompt('Choose a ready spell to remove from the game');
        expect(this.player1).not.toHavePromptButton('Cancel');
        expect(this.player1).toBeAbleToSelect(this.summonGilder);
        this.player1.clickCard(this.summonButterflyMonk);

        expect(this.summonButterflyMonk.location).toBe('purged');
        expect(this.summonGilder.location).toBe('spellboard');
        expect(this.paradox.upgrades.length).toBe(1);
        expect(this.player2.player.chimeraPhase).toBe(3);
        expect(this.player1).toHaveDefaultPrompt();
    });

    it('phase 2: gives the Red Feather without a unit or ready spell to remove', function () {
        this.player2.player.chimeraPhase = 2;
        [this.anchornaut, this.hammerKnight, this.summonGilder, this.summonButterflyMonk].forEach(
            (c) => this.player1.player.moveCard(c, 'discard')
        );
        this.player1.endTurn();
        this.player1.clickOk();

        expect(this.paradox.upgrades.length).toBe(1);
        expect(this.player1).toHaveDefaultPrompt();
    });

    it('phase 3: places Affront to the Phoenix on the left', function () {
        this.player2.player.chimeraPhase = 3;
        this.player1.endTurn();
        this.player1.clickOk();

        expect(this.affrontToThePhoenix.location).toBe('play area');
        expect(this.player2.player.isLeftmostUnit(this.affrontToThePhoenix)).toBe(true);
        expect(this.affrontToThePhoenix.upgrades.length).toBe(0);
        expect(this.player1).toHaveDefaultPrompt();
    });

    it('phase 3: strengthens and clears an Affront already in play', function () {
        this.player2.player.chimeraPhase = 3;
        this.player2.player.moveCard(this.affrontToThePhoenix, 'play area', { leftmost: true });
        this.affrontToThePhoenix.tokens.damage = 3;
        this.affrontToThePhoenix.tokens.exhaustion = 1;
        this.player1.endTurn();
        this.player1.clickOk();

        expect(this.affrontToThePhoenix.upgrades.length).toBe(2);
        expect(this.affrontToThePhoenix.damage).toBe(0);
        expect(this.affrontToThePhoenix.exhausted).toBe(false);
        expect(this.player1).toHaveDefaultPrompt();
    });

    it('phase 3: attaches what is left when the Red Feathers run out', function () {
        this.player2.player.chimeraPhase = 3;
        this.player2.player.moveCard(this.affrontToThePhoenix, 'play area', { leftmost: true });
        this.affrontToThePhoenix.tokens.damage = 3;
        const feathers = this.player2.archives.filter((c) => c.id === 'red-feather');
        feathers.slice(1).forEach((f) => this.player2.attachUpgrade(f, this.ignition));
        this.player1.endTurn();
        this.player1.clickOk();

        expect(this.affrontToThePhoenix.upgrades.length).toBe(1);
        expect(this.affrontToThePhoenix.damage).toBe(0);
        expect(this.player1).toHaveDefaultPrompt();
    });

    it('phase 3 in recovery: Affront comes after aspects are replenished', function () {
        this.player2.player.chimeraPhase = 3;
        this.player2.player.moveCard(this.rampage, 'discard');
        this.paradox.tokens.exhaustion = 2;
        this.ignition.tokens.exhaustion = 2;
        this.player1.endTurn();
        this.player1.clickDone(); // pin dice; 2 aspects bring Red Rains to 4
        this.player1.clickDie(0); // Affront's Kill, at the end of the same round

        // 4 replenished aspects, plus Affront
        expect(this.player2.player.aspectsInPlay.length).toBe(5);
        expect(this.player2.player.isLeftmostUnit(this.affrontToThePhoenix)).toBe(true);
        expect(this.player2.phoenixborn.redRains).toBe(1);
        expect(this.player1.dicepool.length).toBe(5);
    });
});
