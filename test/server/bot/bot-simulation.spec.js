const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const BotSimulation = require('../../../server/game/solo/BotSimulation');
const { getProfile } = require('../../../server/game/solo/BotProfile');

describe('Bot simulation (simulateMain)', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'bot',
            allowSetup: true,
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['anchornaut'],
                hand: ['molten-gold', 'hammer-knight', 'iron-worker'],
                dicepool: ['natural', 'natural'],
                spellboard: []
            },
            player2: {
                dummy: true,
                bot: true,
                botProfile: 'simMain',
                phoenixborn: 'xander-heartsblood',
                inPlay: [],
                hand: ['raptor-herder', 'fade-away'],
                archives: ['raptor-hatchling', 'raptor-hatchling'],
                dicepool: ['natural', 'natural', 'natural', 'natural', 'illusion', 'charm'],
                spellboard: []
            }
        });
        this.bot = this.player2.player;
        this.bot.profile = getProfile('simMain');
        // the copy is rebuilt with the bot to move, as in its own turn
        this.game.activePlayer = this.bot;
        this.scorer = new BotActionScorer(this.bot);
        this.simulation = new BotSimulation(this.bot, this.bot.profile.simulateMain);
        this.action = (card) => {
            const action = this.bot.getAllActions().find((a) => a.card === card);
            action.weight = this.scorer.score(action);
            return action;
        };
        this.usesMain = (action) => (action.cost || []).some((c) => c.actionType === 'main');
    });

    it('sees what an ally does as it comes into play (Raptor Herder summons a hatchling)', function () {
        const herder = this.action(this.raptorHerder);
        const scored = herder.weight;

        this.simulation.rescore([herder], this.usesMain, this.scorer);

        // the scorer counts the ally and a flat value for its ability; the copy has the
        // hatchling on the battlefield as well
        expect(herder.scorerWeight).toBe(scored);
        expect(herder.weight).toBeGreaterThan(scored);
    });

    it('with the turn horizon, plays the copy to the end of the turn before judging it', function () {
        const simulation = new BotSimulation(this.bot, {
            ...this.bot.profile.simulateMain,
            horizon: 'turn'
        });
        const failures = BotSimulation.totals.failures;
        const herder = this.action(this.raptorHerder);
        const scored = herder.weight;

        simulation.rescore([herder], this.usesMain, this.scorer);

        expect(BotSimulation.totals.failures).toBe(failures);
        expect(herder.scorerWeight).toBe(scored);
        expect(herder.weight).toBeGreaterThan(scored);
    });

    it('leaves to the scorer an action whose effect comes later (Fade Away)', function () {
        const fadeAway = this.bot
            .getAllActions()
            .find((a) => a.card === this.fadeAway && this.usesMain(a));
        expect(fadeAway).toBeDefined();
        fadeAway.weight = 3;

        this.simulation.rescore([fadeAway], this.usesMain, this.scorer);

        expect(fadeAway.weight).toBe(3);
    });

    it('does not use the game’s own random numbers', function () {
        const herder = this.action(this.raptorHerder);
        const saved = Math.random;
        let calls = 0;
        Math.random = () => {
            calls++;
            return saved();
        };
        try {
            this.simulation.rescore([herder], this.usesMain, this.scorer);
        } finally {
            Math.random = saved;
        }

        expect(calls).toBe(0);
    });

    it('leaves the game it judges as it was', function () {
        const herder = this.action(this.raptorHerder);

        this.simulation.rescore([herder], this.usesMain, this.scorer);

        expect(this.raptorHerder.location).toBe('hand');
        expect(this.bot.unitsInPlay).toEqual([]);
        expect(this.bot.dice.filter((d) => !d.exhausted).length).toBe(6);
    });

    describe('resampling what the bot cannot know', function () {
        const state = () => ({
            players: {
                bot: { cardPiles: { hand: [{ id: 'a' }], deck: [{ id: 'b' }, { id: 'c' }] } },
                human: {
                    cardPiles: {
                        hand: [{ id: 'x' }, { id: 'y' }],
                        deck: [{ id: 'z' }, { id: 'w' }, { id: 'v' }]
                    }
                }
            }
        });

        it("keeps the bot's hand and deals the opponent a hand of the same size", function () {
            const copy = BotSimulation.resample(state(), 'bot', () => 0.3);

            expect(copy.players.bot.cardPiles.hand).toEqual([{ id: 'a' }]);
            expect(copy.players.bot.cardPiles.deck.map((c) => c.id).sort()).toEqual(['b', 'c']);
            const human = copy.players.human.cardPiles;
            expect(human.hand.length).toBe(2);
            expect([...human.hand, ...human.deck].map((c) => c.id).sort()).toEqual([
                'v',
                'w',
                'x',
                'y',
                'z'
            ]);
        });
    });
});
