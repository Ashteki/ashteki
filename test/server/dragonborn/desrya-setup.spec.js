const GameStateWriter = require('../../../server/gamenode/GameStateWriter');

describe('Desrya setup', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'dragonborn',
            allowSetup: true,
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['blue-jaguar'],
                dicepool: ['natural', 'natural', 'charm', 'charm']
            },
            player2: {
                dummy: true,
                phoenixborn: 'desrya',
                behaviour: 'scatha-behaviour',
                ultimate: 'desrya-ultimate',
                spellboard: [],
                dicepool: ['dragon', 'dragon', 'dragon', 'dragon', 'dragon'],
                deck: [
                    'beckoning-call',
                    'futurescrape',
                    'requiem',
                    'stardust',
                    'sunburst',
                    'supernova',
                    'requiem',
                    'sunburst'
                ],
                archives: ['blindside', 'lull', 'wane']
            }
        });
    });

    it('has 30 life and starts with 4 facedown aspects of alternating blood', function () {
        expect(this.desrya.life).toBe(30);
        expect(this.player2.threatZone.map((c) => c.blood)).toEqual([1, 2, 1, 2]);
        expect(this.player2.threatZone.every((c) => c.facedown)).toBe(true);
    });

    it('keeps her conjured reaction spells in the conjuration pile', function () {
        expect(this.player2.archives.map((c) => c.id).sort()).toEqual([
            'blindside',
            'lull',
            'wane'
        ]);
        expect(this.wane.isSpell).toBe(true);
        expect(this.wane.discardLocation).toBe('archives');
    });

    it('sends the conjured reaction spells in the game state', function () {
        const state = new GameStateWriter(this.game).getState(this.player1.name);
        const archives = state.players[this.player2.name].cardPiles.archives;

        expect(archives.length).toBe(3);
        expect(archives.every((c) => c.isConjuration)).toBe(true);
    });

    it('can set a conjured reaction spell aside and take it back', function () {
        const player = this.player2.player;

        player.moveCard(this.wane, 'purged');
        expect(this.wane.location).toBe('purged');

        player.moveCard(this.wane, 'archives');
        expect(this.wane.location).toBe('archives');
    });
});
