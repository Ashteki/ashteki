const Card = require('../../server/game/Card.js');

describe('Card alt arts', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                phoenixborn: 'coal-roarkwin',
                inPlay: ['anchornaut']
            },
            player2: {
                phoenixborn: 'aradel-summergaard'
            }
        });

        this.owner = this.player1.player;
        this.owner.user.altArts = { anchornaut: ['anchornaut-alt1', 'anchornaut-alt2'] };
        this.makeCard = (imageStub) =>
            new Card(this.owner, {
                ...this.anchornaut.cardData,
                imageStub: imageStub
            });
    });

    it('defaults to the first user alt for a plain deck card', function () {
        const card = this.makeCard(undefined);

        expect(card.altArts).toEqual(['anchornaut', 'anchornaut-alt1', 'anchornaut-alt2']);
        expect(card.imageStub).toBe('anchornaut-alt1');
    });

    it('keeps a themed deck art as the default and in the cycle', function () {
        const kevin = 'https://cdn.ashteki.com/KEVIN/anchornaut.jpg';
        const card = this.makeCard(kevin);
        this.game.allCards.push(card);

        expect(card.imageStub).toBe(kevin);
        expect(card.altArts).toEqual(['anchornaut', kevin, 'anchornaut-alt1', 'anchornaut-alt2']);

        const seen = [];
        for (let i = 0; i < 4; i++) {
            this.game.cardAltClicked('player1', card.uuid);
            seen.push(card.imageStub);
        }

        expect(seen).toEqual(['anchornaut-alt1', 'anchornaut-alt2', 'anchornaut', kevin]);
    });
});
