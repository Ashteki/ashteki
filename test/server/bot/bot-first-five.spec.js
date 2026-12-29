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

// the deck of Schmendrix's report (December 2026), with none of its first five marked: the bot
// took Summon Scrawler, Salamander Monk and Cinder Spirit, Fire Archer and Raptor Herder, whose
// round 1 takes 6 of its 10 dice, 7 with Hope's ability
const HopeDeck = {
    name: 'Hope swarm',
    phoenixborn: [{ id: 'hope-everthorn', count: 1 }],
    dicepool: [
        { magic: 'time', count: 3 },
        { magic: 'sympathy', count: 4 },
        { magic: 'ceremonial', count: 3 }
    ],
    cards: [
        { id: 'summon-scrawler', count: 1 },
        { id: 'summon-salamander-monk', count: 1 },
        { id: 'summon-cinder-spirit', count: 1 },
        { id: 'summon-seafoam-snapper', count: 1 },
        { id: 'summon-vampire-bat-swarm', count: 1 },
        { id: 'fire-archer', count: 1 },
        { id: 'raptor-herder', count: 2 },
        { id: 'master-vampire', count: 1 },
        { id: 'twilight-alchemist', count: 1 },
        { id: 'undaunted', count: 2 },
        { id: 'reverberate', count: 3 },
        { id: 'summon-radiant-leviathan', count: 2 },
        { id: 'to-shadows', count: 2 },
        { id: 'final-cry', count: 2 },
        { id: 'sympathy-pain', count: 2 },
        { id: 'void-pulse', count: 2 }
    ],
    conjurations: [
        { id: 'scrawler', count: 4 },
        { id: 'salamander-monk', count: 2 },
        { id: 'salamander-monk-spirit', count: 2 },
        { id: 'cinder-spirit', count: 3 },
        { id: 'seafoam-snapper', count: 2 },
        { id: 'vampire-bat-swarm', count: 3 }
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
            this.game = game;
            return this.hands.bot1;
        };

        // the dice round 1 takes: the first five played, its books used once, and the
        // phoenixborn's ability
        this.roundOneDice = (hand, phoenixborn) => {
            const total = (cost) => Object.values(cost || {}).reduce((sum, n) => sum + n, 0);
            const cards = this.runner.cardsByStub;
            return hand.reduce(
                (sum, id) =>
                    sum +
                    total(cards[id].magicCost) +
                    (this.type(id) === 'Ready Spell' ? total(cards[id].effectMagicCost) : 0),
                total(cards[phoenixborn].effectMagicCost)
            );
        };

        this.type = (stub) => this.runner.cardsByStub[stub].type;
    });

    it('chooses three books and two units when the deck marks no first five', function () {
        const hand = this.firstFive(TestDeck, 'default');

        expect(hand.length).toBe(5);
        expect(hand.filter((id) => Books.includes(id)).length).toBe(3);
        expect(hand.filter((id) => this.type(id) === 'Ally').length).toBe(2);
    });

    it('chooses the cards that use all ten of its dice in round 1', function () {
        const hand = this.firstFive(HopeDeck, 'default');

        expect(hand).toContain('master-vampire');
        expect(this.roundOneDice(hand, 'hope-everthorn')).toBe(10);
        expect(hand.filter((id) => this.type(id) === 'Ready Spell').length).toBe(3);
        expect(hand.filter((id) => this.type(id) === 'Ally').length).toBe(2);

        const cheapest = this.firstFive(HopeDeck, 'ffCheapest');
        expect(cheapest).not.toContain('master-vampire');
        expect(this.roundOneDice(cheapest, 'hope-everthorn')).toBeLessThan(10);
    });

    it('counts the dice of the marked cards when it chooses the rest', function () {
        // Scrawler and Cinder Spirit books, Fire Archer and Hope's ability: 5 dice
        const marked = ['summon-scrawler', 'summon-cinder-spirit', 'fire-archer'];
        const deck = Object.assign({}, HopeDeck, {
            cards: HopeDeck.cards.map((c) => Object.assign({}, c, { ff: marked.includes(c.id) }))
        });
        const hand = this.firstFive(deck, 'default');

        expect(hand).toEqual(jasmine.arrayContaining(marked));
        expect(hand).toContain('master-vampire');
        expect(this.roundOneDice(hand, 'hope-everthorn')).toBe(10);
    });

    it('does not choose more than its dice of one magic pay for', function () {
        // Master Vampire, Vampire Bat Swarm and Fire Archer need 3 ceremonial dice, and the
        // deck has 2
        const deck = Object.assign({}, HopeDeck, {
            dicepool: [
                { magic: 'time', count: 4 },
                { magic: 'sympathy', count: 4 },
                { magic: 'ceremonial', count: 2 }
            ]
        });
        const hand = this.firstFive(deck, 'default');

        const ceremonial = ['master-vampire', 'summon-vampire-bat-swarm', 'fire-archer'];
        expect(hand.filter((id) => ceremonial.includes(id)).length).toBeLessThan(3);
        expect(this.roundOneDice(hand, 'hope-everthorn')).toBe(10);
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

    it('leaves chained cards out of its first five, even when the deck marks them', function () {
        // Meteor, River Skald and Golden Veil are on the Chained List
        const chained = ['meteor', 'river-skald', 'golden-veil'];
        const marked = ['meteor', 'river-skald', 'reverberate'];
        const deck = Object.assign({}, TestDeck, {
            cards: [...TestDeck.cards, ...chained.map((id) => ({ id, count: 3 }))].map((c) =>
                Object.assign({}, c, { ff: marked.includes(c.id) })
            )
        });

        for (const profile of ['default', 'baseline', 'ffOwn', 'ffRandom']) {
            for (let i = 0; i < 5; i++) {
                const hand = this.firstFive(deck, profile);

                expect(hand.length).toBe(5);
                expect(hand.filter((id) => chained.includes(id))).toEqual([]);
            }
        }

        expect(this.firstFive(deck, 'baseline')).toContain('reverberate');
    });

    it('says in the chat when it takes a marked chained card out of its first five', function () {
        const deck = Object.assign({}, TestDeck, {
            cards: [
                ...TestDeck.cards,
                { id: 'meteor', count: 3, ff: true },
                { id: 'river-skald', count: 3 }
            ]
        });
        this.firstFive(deck, 'default');

        const log = this.game.getPlainTextLog();
        expect(log).toContain('bot1: Meteor is chained, so removing from first five');
        expect(log.split('Meteor is chained').length - 1).toBe(2); // once for each bot
        // River Skald is chained but not marked, so there is nothing to say
        expect(log).not.toContain('River Skald is chained');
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
