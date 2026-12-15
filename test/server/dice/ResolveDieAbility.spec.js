const { CardType } = require('../../../server/constants.js');

describe('Resolve die ability game action', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                phoenixborn: 'tash-cantasita',
                inPlay: ['anchornaut'],
                spellboard: ['summon-thunder-hulk'],
                dicepool: ['artifice', 'natural']
            },
            player2: {
                phoenixborn: 'coal-roarkwin',
                inPlay: ['iron-worker']
            }
        });

        this.resolveDie = (properties) => {
            const game = this.player1.game;
            game.actions
                .resolveDieAbility(properties)
                .resolve(this.player1.dicepool[0], game.getFrameworkContext(this.player1.player));
            game.continue();
        };
    });

    it('lets the power target any card it normally could', function () {
        this.resolveDie({});

        expect(this.player1).toHavePrompt('Choose a card to place this die on');
        expect(this.player1).toBeAbleToSelect(this.anchornaut);
        expect(this.player1).toBeAbleToSelect(this.tashCantasita);
        expect(this.player1).toBeAbleToSelect(this.summonThunderHulk);
    });

    it('restricts the power to targetCardType', function () {
        this.resolveDie({ targetCardType: CardType.ReadySpell });

        expect(this.player1).toHavePrompt('Choose a card to place this die on');
        expect(this.player1).not.toBeAbleToSelect(this.anchornaut);
        expect(this.player1).not.toBeAbleToSelect(this.tashCantasita);
        expect(this.player1).toBeAbleToSelect(this.summonThunderHulk);
        this.player1.clickCard(this.summonThunderHulk);

        expect(this.summonThunderHulk.dieUpgrades.length).toBe(1);
        expect(this.player1.dicepool.length).toBe(1);
    });

    it('does not change the die power for later uses', function () {
        this.resolveDie({ targetCardType: CardType.ReadySpell });
        this.player1.clickCard(this.summonThunderHulk);

        const power = this.summonThunderHulk.dieUpgrades[0].getPowerDieAction();
        expect(power.properties.target.cardType).toBeUndefined();
    });

    it('places the die on targetCard without a prompt', function () {
        this.resolveDie({ targetCard: this.anchornaut });

        expect(this.anchornaut.dieUpgrades.length).toBe(1);
        expect(this.player1.dicepool.length).toBe(1);
    });
});
