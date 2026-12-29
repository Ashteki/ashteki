const BotChoicePolicy = require('../../../server/game/solo/BotChoicePolicy');

// Pride: the unit cannot be guarded, and cannot be guarded against when it attacks
describe('Bot and Pride', function () {
    beforeEach(function () {
        this.start = (inPlay) => {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'maeoni-viper',
                    inPlay: ['hammer-knight'],
                    dicepool: ['natural'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile: 'default',
                    phoenixborn: 'dimona-odinstar',
                    inPlay,
                    spellboard: [],
                    hand: ['pride'],
                    dicepool: ['divine']
                }
            });
            this.bot = this.player2.player;
        };
    });

    it('counts it as a help to its unit', function () {
        this.start(['holy-knight']);
        expect(new BotChoicePolicy(this.bot).classifyAlteration(this.pride)).toBe('help');
    });

    it("puts it on its own unit, not the opponent's better one", function () {
        this.start(['rayward-recruit']);
        this.player1.endTurn();
        expect(this.pride.parent).toBe(this.raywardRecruit);
        expect(this.hammerKnight.upgrades.length).toBe(0);
    });

    it("does not put it on an opponent's unit with none of its own", function () {
        this.start([]);
        this.player1.endTurn();
        expect(this.pride.location).toBe('hand');
        expect(this.hammerKnight.upgrades.length).toBe(0);
    });
});
