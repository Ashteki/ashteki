const Dice = require('../../../../server/game/dice');

describe('Zenith aspect', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'chimera',
            player1: {
                phoenixborn: 'coal-roarkwin',
                inPlay: ['anchornaut', 'hammer-knight', 'shade-prowler'],
                spellboard: ['sacred-ground'],
                dicepool: ['natural', 'charm', 'charm', 'divine'],
                deck: ['purge', 'freezing-blast', 'molten-gold'],
                hand: ['summon-iron-rhino', 'golden-veil']
            },
            player2: {
                dummy: true,
                phoenixborn: 'end-of-argaia',
                behaviour: 'argaia-behaviour',
                ultimate: 'argaia-ultimate',
                inPlay: ['burning-sand', 'respark'],
                deck: ['annihilation', 'rampage', 'rampage', 'rampage', 'rampage'],
                spellboard: [],
                threatZone: ['zenith'],
                dicepool: ['rage', 'rage', 'rage', 'rage', 'rage'],
                archives: ['red-feather', 'red-feather', 'red-feather', 'affront-to-the-phoenix']
            }
        });
    });

    beforeEach(function () {
        spyOn(Dice, 'd12Roll').and.returnValue(1); // reveal
        this.burningSand.tokens.exhaustion = 1;
        this.respark.tokens.exhaustion = 1;
    });

    function resolveBurningSand(test, units) {
        test.player1.endTurn();
        test.player1.clickOk();
        units.forEach((u) => test.player1.clickCard(u));
    }

    it("resolves the aspects' end of round effects, but not the opponent's", function () {
        this.player2.attachUpgrade(
            this.player2.archives.find((c) => c.id === 'red-feather'),
            this.respark
        );
        this.player1.player.phoenixborn.tokens.damage = 0;
        resolveBurningSand(this, [this.anchornaut, this.hammerKnight, this.shadeProwler]);

        expect(this.zenith.facedown).toBe(false);
        expect(this.anchornaut.location).toBe('discard');
        expect(this.hammerKnight.damage).toBe(1);
        expect(this.player2.threatZone.length).toBe(1); // respark
        expect(this.coalRoarkwin.damage).toBe(1); // red feather
        expect(this.game.round).toBe(1);
        expect(this.player1).toHaveDefaultPrompt();
    });

    it("doesn't flicker the opponent's units", function () {
        this.player2.player.moveCard(this.burningSand, 'discard');
        this.player1.endTurn();
        this.player1.clickOk();

        expect(this.shadeProwler.location).toBe('play area');
        expect(this.player2.threatZone.length).toBe(1);
        expect(this.player1).toHaveDefaultPrompt();
    });

    it('leaves effects that last until the end of the round in place', function () {
        this.player1.clickCard(this.sacredGround);
        this.player1.clickPrompt('Sacred Ground');
        expect(this.hammerKnight.armor).toBe(1);
        const until = this.game.effectEngine.effects.filter((e) => e.duration === 'custom').length;
        expect(until).toBeGreaterThan(0);
        let armorAfterZenith;
        this.game.on('onTurnEnded', (event) => {
            if (event.player === this.player2.player) {
                armorAfterZenith = this.hammerKnight.armor;
            }
        });

        resolveBurningSand(this, [this.anchornaut, this.hammerKnight, this.shadeProwler]);

        expect(this.zenith.facedown).toBe(false);
        expect(armorAfterZenith).toBe(1);
    });

    it('finds no unit for Annihilation when Burning Sand has destroyed them all', function () {
        this.player1.player.moveCard(this.hammerKnight, 'discard');
        this.player1.player.moveCard(this.shadeProwler, 'archives');
        this.player2.player.moveCard(this.respark, 'discard');
        this.player2.player.moveCard(this.annihilation, 'play area');
        this.player1.player.moveCard(this.goldenVeil, 'hand');
        resolveBurningSand(this, [this.anchornaut]);

        expect(this.anchornaut.location).toBe('discard');
        expect(this.zenith.facedown).toBe(false);
        expect(this.player1).toHaveDefaultPrompt();
    });

    it('lets Affront to the Phoenix remove a die attached to a card', function () {
        this.player2.player.moveCard(this.burningSand, 'discard');
        this.player2.player.moveCard(this.respark, 'discard');
        this.player2.player.moveCard(this.affrontToThePhoenix, 'play area');
        this.affrontToThePhoenix.tokens.exhaustion = 1;
        this.player1.attachDie(1, this.hammerKnight);
        const pool = [...this.player1.dicepool];
        expect(pool.length).toBe(3);
        this.player1.endTurn();
        this.player1.clickOk();

        expect(this.player1).toHavePrompt('Choose a die to remove from the game');
        const die = this.player1.clickDieUpgrade(this.hammerKnight);

        expect(this.hammerKnight.dieUpgrades.length).toBe(0);
        expect(die.parent).toBeNull();
        expect(this.player1.dicepool).toEqual(pool);
        expect(this.game.round).toBe(1);
        expect(this.player1).toHaveDefaultPrompt();
    });
});
