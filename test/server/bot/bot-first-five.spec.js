const BotGameRunner = require('../../../server/game/solo/BotGameRunner');
const FirstFivePrompt = require('../../../server/game/gamesteps/setup/FirstFivePrompt');
const { loadCards } = require('../../../server/services/CardDataLoader');

const Books = [
    'summon-cinder-spirit',
    'summon-cloudburst-gryphon',
    'summon-turtle-guard',
    'summon-light-bringer'
];

// a Tash Cantasita deck with four books and no first five marked, as a player's deck may have
const TestDeck = {
    name: 'Four books',
    phoenixborn: [{ id: 'tash-cantasita', count: 1 }],
    dicepool: [
        { magic: 'time', count: 4 },
        { magic: 'divine', count: 4 },
        { magic: 'sympathy', count: 2 }
    ],
    cards: [
        { id: 'lethal-blade', count: 3 },
        ...Books.map((id) => ({ id, count: 1 })),
        { id: 'light-swordsman', count: 3 },
        { id: 'glory-aspirant', count: 1 },
        { id: 'sonic-swordsman', count: 3 },
        { id: 'reverberate', count: 3 },
        { id: 'fork-lightning', count: 2 },
        { id: 'crescendo', count: 1 },
        { id: 'oceans-gift', count: 2 },
        { id: 'undaunted', count: 1 },
        { id: 'crystal-armor', count: 2 },
        { id: 'excavate', count: 1 },
        { id: 'twilight-alchemist', count: 1 },
        { id: 'timestopper', count: 1 },
        { id: 'shepherd-of-lost-souls', count: 1 },
        { id: 'accelerate', count: 1 }
    ],
    conjurations: [
        { id: 'cinder-spirit', count: 3 },
        { id: 'cloudburst-gryphon', count: 2 },
        { id: 'turtle-guard', count: 2 },
        { id: 'light-bringer', count: 2 }
    ]
};

describe('Bot first five', function () {
    beforeAll(function () {
        this.runner = new BotGameRunner({ cards: loadCards(), maxRounds: 1 });
    });

    beforeEach(function () {
        // the hands just after the first five, before the game plays on
        this.hands = {};
        const hands = this.hands;
        const done = FirstFivePrompt.prototype.handleDoneCommand;
        spyOn(FirstFivePrompt.prototype, 'handleDoneCommand').and.callFake(function (player) {
            done.call(this, player);
            hands[player.name] = player.hand.map((card) => card.id);
        });

        this.firstFive = (deck, profile) => {
            const { game } = this.runner.createGame('ff', { bot1: profile, bot2: profile });
            game.selectDeck('bot1', this.runner.expandDeck(deck));
            game.selectDeck('bot2', this.runner.expandDeck(deck));
            game.gameFirstPlayer = game.getPlayerByName('bot1');
            game.initialise();
            return this.hands.bot1;
        };

        this.type = (stub) => this.runner.cardsByStub[stub].type;
    });

    it('chooses three books and two units when the deck marks no first five', function () {
        const hand = this.firstFive(TestDeck, 'default');

        expect(hand.length).toBe(5);
        expect(hand.filter((id) => Books.includes(id)).length).toBe(3);
        expect(hand.filter((id) => this.type(id) === 'Ally').length).toBe(2);
    });

    it("keeps the deck's marked first five", function () {
        const marked = ['reverberate', 'fork-lightning', 'crescendo', 'excavate', 'accelerate'];
        const deck = Object.assign({}, TestDeck, {
            cards: TestDeck.cards.map((c) => Object.assign({}, c, { ff: marked.includes(c.id) }))
        });

        expect(this.firstFive(deck, 'default').sort()).toEqual([...marked].sort());
        expect(this.firstFive(deck, 'ffOwn').filter((id) => Books.includes(id)).length).toBe(3);
    });

    it('fills the slots left after a partly marked first five', function () {
        const deck = Object.assign({}, TestDeck, {
            cards: TestDeck.cards.map((c) =>
                Object.assign({}, c, { ff: c.id === 'summon-turtle-guard' || c.id === 'excavate' })
            )
        });
        const hand = this.firstFive(deck, 'default');

        expect(hand).toContain('summon-turtle-guard');
        expect(hand).toContain('excavate');
        expect(hand.filter((id) => Books.includes(id)).length).toBe(3);
    });

    it('leaves out a book its dice pool cannot pay for', function () {
        // Summon Cinder Spirit needs time dice
        const deck = Object.assign({}, TestDeck, {
            dicepool: [
                { magic: 'divine', count: 6 },
                { magic: 'sympathy', count: 4 }
            ]
        });
        const hand = this.firstFive(deck, 'ffOwn');

        expect(hand).not.toContain('summon-cinder-spirit');
    });
});
