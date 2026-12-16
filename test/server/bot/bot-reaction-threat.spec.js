const BotReactionThreat = require('../../../server/game/solo/BotReactionThreat');
const { chanceInHand } = BotReactionThreat;

describe('Bot reaction threat model', function () {
    it('works out the chance a hand holds a card', function () {
        expect(chanceInHand(4, 2, 1)).toBeCloseTo(0.5, 5);
        // 30 unseen cards, 3 copies, a hand of 5: 1 - (27C5 / 30C5)
        expect(chanceInHand(30, 3, 5)).toBeCloseTo(1 - 80730 / 142506, 5);
        expect(chanceInHand(10, 0, 5)).toBe(0);
        expect(chanceInHand(3, 3, 1)).toBe(1);
    });

    describe('against an opponent', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'jessa-na-ni',
                    inPlay: ['iron-worker'],
                    dicepool: ['natural', 'ceremonial'],
                    hand: ['ice-trap'],
                    deck: ['ice-trap', 'anchornaut', 'anchornaut']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile: 'default',
                    phoenixborn: 'saria-guideman',
                    inPlay: ['anchornaut'],
                    dicepool: ['charm', 'natural']
                }
            });
            this.model = new BotReactionThreat(this.player2.player);
            this.opponent = this.player1.player;
            this.game.gameFormat = 'precon';
            this.unseen = () => this.opponent.hand.length + this.opponent.deck.length;
        });

        const spells = (threats) => threats.filter((t) => t.spell).map((t) => t.card.id);

        it('lists a reaction spell from a known deck list, with the chance it is in hand', function () {
            const threat = this.model.threats().find((t) => t.card.id === 'ice-trap');
            expect(threat).toBeDefined();
            expect(threat.events).toEqual(['onCardEntersPlay']);
            // 2 copies among the unseen cards (hand and deck), a hand of 1
            expect(threat.chance).toBeCloseTo(chanceInHand(this.unseen(), 2, 1), 5);
            expect(threat.chance).toBeGreaterThan(0);
        });

        it("lists the reactions on the opponent's cards in play", function () {
            const threat = this.model.threats().find((t) => t.card === this.jessaNaNi);
            expect(threat).toBeDefined();
            expect(threat.spell).toBe(false);
            expect(threat.chance).toBe(1);
            expect(threat.events).toEqual(['onCardDestroyed']);
        });

        it('leaves out a reaction its dice cannot pay for', function () {
            const lowered = this.opponent.dice.map((d) => ({
                magic: d.magic,
                level: d.magic === 'natural' ? 'class' : d.level,
                exhausted: false
            }));
            expect(spells(this.model.threats(lowered))).toEqual([]);

            this.opponent.dice.find((d) => d.magic === 'natural').exhaust();
            expect(spells(this.model.threats())).toEqual([]);
        });

        it('leaves out reaction spells once the opponent has played one this turn', function () {
            this.opponent.limitedPlayed = 1;
            expect(spells(this.model.threats())).toEqual([]);
        });

        it('leaves out reaction spells when the opponent has no cards in hand', function () {
            this.player1.moveCard(this.iceTrap, 'deck');
            expect(this.opponent.hand.length).toBe(0);
            expect(spells(this.model.threats())).toEqual([]);
        });

        it('counts only reaction spells seen this game when the list is hidden', function () {
            this.game.gameFormat = 'constructed';
            expect(spells(this.model.threats())).toEqual([]);

            const deckTrap = this.opponent.deck.find((c) => c.id === 'ice-trap');
            this.player1.moveCard(deckTrap, 'discard');
            const threat = this.model.threats().find((t) => t.card.id === 'ice-trap');
            expect(threat).toBeDefined();
            // up to 2 more copies among the unseen cards, a hand of 1
            expect(threat.chance).toBeCloseTo(chanceInHand(this.unseen(), 2, 1), 5);
        });

        it('sums the chances of the threats an event would trigger', function () {
            expect(this.model.exposure(['onCardEntersPlay'])).toBeCloseTo(
                chanceInHand(this.unseen(), 2, 1),
                5
            );
            expect(this.model.exposure(['onCardDestroyed'])).toBe(1);
            expect(this.model.exposure(['onAttackersDeclared'])).toBe(0);
        });
    });
});
