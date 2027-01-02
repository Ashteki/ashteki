describe('deckBuilder', function () {
    let db;

    beforeAll(async function () {
        db = await import('../../client/Components/Decks/deckBuilder.mjs');
    });

    const cardsById = {
        'aradel-summergaard': {
            stub: 'aradel-summergaard',
            name: 'Aradel Summergaard',
            type: 'Phoenixborn'
        },
        'coal-roarkwin': {
            stub: 'coal-roarkwin',
            name: 'Coal Roarkwin',
            type: 'Phoenixborn',
            conjurations: [{ stub: 'ember-heart' }]
        },
        'ember-heart': { stub: 'ember-heart', name: 'Ember Heart', type: 'Conjuration', copies: 1 },
        'molten-gold': { stub: 'molten-gold', name: 'Molten Gold', type: 'Action Spell' },
        'summon-blue-jaguar': {
            stub: 'summon-blue-jaguar',
            name: 'Summon Blue Jaguar',
            type: 'Ready Spell',
            phoenixborn: 'Aradel Summergaard',
            conjurations: [{ stub: 'blue-jaguar' }]
        },
        'blue-jaguar': { stub: 'blue-jaguar', name: 'Blue Jaguar', type: 'Conjuration', copies: 2 },
        'summon-mist-spirit': {
            stub: 'summon-mist-spirit',
            name: 'Summon Mist Spirit',
            type: 'Ready Spell',
            conjurations: [{ stub: 'mist-spirit' }]
        },
        'summon-iron-rhino': {
            stub: 'summon-iron-rhino',
            name: 'Summon Iron Rhino',
            type: 'Ready Spell',
            conjurations: [{ stub: 'iron-rhino' }]
        },
        'iron-rhino': {
            stub: 'iron-rhino',
            name: 'Iron Rhino',
            type: 'Conjuration',
            copies: 1,
            conjurations: [{ stub: 'rhino-calf' }]
        },
        'rhino-calf': { stub: 'rhino-calf', name: 'Rhino Calf', type: 'Conjuration', copies: 3 },
        'corpse-of-viros': {
            stub: 'corpse-of-viros',
            name: 'The Corpse of Viros',
            type: 'Chimera',
            behaviourCard: 'viros-behaviour',
            ultimateCard: 'viros-ultimate'
        },
        'viros-behaviour': { stub: 'viros-behaviour', name: 'Viros Behaviour', type: 'Behaviour' },
        'viros-ultimate': { stub: 'viros-ultimate', name: 'Viros Ultimate', type: 'Ready Spell' }
    };
    const pool = Object.values(cardsById);

    it('tells which cards a kind of deck can use', function () {
        const kinds = [{}, { deckType: 'chimera' }, { deckType: 'dragonborn' }];

        expect(kinds.map((card) => db.isForDeckKind(card, false))).toEqual([true, false, false]);
        expect(kinds.map((card) => db.isForDeckKind(card, true))).toEqual([false, true, false]);
    });

    describe('parseCardList', function () {
        it('reads counts, names and first five markers', function () {
            expect(db.parseCardList('3 Molten Gold ff\n2x summon blue jaguar\n', pool)).toEqual([
                { id: 'molten-gold', count: 3, ff: true },
                { id: 'summon-blue-jaguar', count: 2, ff: false }
            ]);
        });

        it('matches a stub, or part of a name that only one card has', function () {
            expect(db.parseCardList('1 molten-gold\n1 mist spi', pool)).toEqual([
                { id: 'molten-gold', count: 1, ff: false },
                { id: 'summon-mist-spirit', count: 1, ff: false }
            ]);
        });

        it('reads the first five mark in any case', function () {
            expect(db.parseCardList('3 Molten Gold FF\n1 Summon Mist Spirit Ff', pool)).toEqual([
                { id: 'molten-gold', count: 3, ff: true },
                { id: 'summon-mist-spirit', count: 1, ff: true }
            ]);
        });

        it('adds up repeated cards', function () {
            expect(db.parseCardList('1 Molten Gold\n2 Molten Gold ff', pool)).toEqual([
                { id: 'molten-gold', count: 3, ff: true }
            ]);
        });

        it('leaves out lines without a count, unknown or ambiguous names, and cards outside the main list', function () {
            const text =
                'Molten Gold\n2 Nonsense\n1 Summon\n1 Aradel Summergaard\n1 Blue Jaguar\n1 Viros Behaviour\n1 Viros Ultimate';
            expect(db.parseCardList(text, pool)).toEqual([]);
        });
    });

    it('formats a card list that parses back to the same cards', function () {
        const cards = [
            { id: 'molten-gold', count: 3, ff: true },
            { id: 'summon-blue-jaguar', count: 1, ff: false }
        ];
        const text = db.formatCardList(cards, cardsById);

        expect(text).toBe('3 Molten Gold ff\n1 Summon Blue Jaguar\n');
        expect(db.parseCardList(text, pool)).toEqual(cards);
    });

    it('appends a line, starting a new line if needed', function () {
        expect(db.appendLine('', '1 A\n')).toBe('1 A\n');
        expect(db.appendLine('1 A\n', '1 B\n')).toBe('1 A\n1 B\n');
        expect(db.appendLine('1 A', '1 B\n')).toBe('1 A\n1 B\n');
    });

    describe('changeCardCount', function () {
        const moltenGold = cardsById['molten-gold'];

        it('appends a line for a card the list does not have', function () {
            expect(db.changeCardCount('', moltenGold, 1, pool)).toBe('1 Molten Gold\n');
            expect(db.changeCardCount('1 Summon Mist Spirit', moltenGold, 1, pool)).toBe(
                '1 Summon Mist Spirit\n1 Molten Gold\n'
            );
        });

        it("raises the count on the card's first line, keeping the other lines", function () {
            const text = '1 Summon Mist Spirit\n2x molten gold ff\n1 Molten Gold\n';

            expect(db.changeCardCount(text, moltenGold, 1, pool)).toBe(
                '1 Summon Mist Spirit\n3 molten gold ff\n1 Molten Gold\n'
            );
        });

        it('lowers the counts from the last line up, dropping lines that reach 0', function () {
            const text = '2 Molten Gold ff\n1 Summon Mist Spirit\n1 Molten Gold\n';

            expect(db.changeCardCount(text, moltenGold, -1, pool)).toBe(
                '2 Molten Gold ff\n1 Summon Mist Spirit\n'
            );
            expect(db.changeCardCount(text, moltenGold, -2, pool)).toBe(
                '1 Molten Gold ff\n1 Summon Mist Spirit\n'
            );
            expect(db.changeCardCount(text, moltenGold, -5, pool)).toBe('1 Summon Mist Spirit\n');
        });

        it('leaves the text alone when removing a card it does not have', function () {
            expect(db.changeCardCount('1 Summon Mist Spirit\n', moltenGold, -1, pool)).toBe(
                '1 Summon Mist Spirit\n'
            );
        });
    });

    describe('setFirstFive', function () {
        const moltenGold = cardsById['molten-gold'];

        it("marks the card's first line, keeping the other lines", function () {
            const text = '1 Summon Mist Spirit\n2x molten gold\n1 Molten Gold\n';

            expect(db.setFirstFive(text, moltenGold, true, pool)).toBe(
                '1 Summon Mist Spirit\n2 molten gold ff\n1 Molten Gold\n'
            );
        });

        it('leaves a card that is already marked, or not in the list', function () {
            const marked = '1 Molten Gold\n1 Molten Gold ff\n';

            expect(db.setFirstFive(marked, moltenGold, true, pool)).toBe(marked);
            expect(db.setFirstFive('1 Summon Mist Spirit', moltenGold, true, pool)).toBe(
                '1 Summon Mist Spirit'
            );
        });

        it("takes the mark off all the card's lines", function () {
            const text = '2 Molten Gold ff\n1 Summon Mist Spirit ff\n1 molten gold ff\n';

            expect(db.setFirstFive(text, moltenGold, false, pool)).toBe(
                '2 Molten Gold\n1 Summon Mist Spirit ff\n1 molten gold\n'
            );
        });

        it('gives text that parses with the card in or out of the first five', function () {
            const marked = db.setFirstFive('3 Molten Gold\n', moltenGold, true, pool);

            expect(db.parseCardList(marked, pool)).toEqual([
                { id: 'molten-gold', count: 3, ff: true }
            ]);
            expect(
                db.parseCardList(db.setFirstFive(marked, moltenGold, false, pool), pool)
            ).toEqual([{ id: 'molten-gold', count: 3, ff: false }]);
        });
    });

    describe('parseDiceList', function () {
        it('reads magic names and short forms, adding up repeats', function () {
            expect(db.parseDiceList('3 Charm\n2x nat\n2 cha\n3 nature')).toEqual([
                { magic: 'charm', count: 5 },
                { magic: 'natural', count: 5 }
            ]);
        });

        it('only allows rage dice in chimera decks', function () {
            expect(db.parseDiceList('5 rage\n1 bogus')).toEqual([]);
            expect(db.parseDiceList('5 rage', true)).toEqual([{ magic: 'rage', count: 5 }]);
        });
    });

    it('derives conjurations from the phoenixborn, the cards, and conjurations in turn', function () {
        expect(
            db.deriveConjurations(
                ['coal-roarkwin', 'summon-blue-jaguar', 'summon-iron-rhino', 'summon-blue-jaguar'],
                cardsById
            )
        ).toEqual([
            { id: 'ember-heart', count: 1 },
            { id: 'blue-jaguar', count: 2 },
            { id: 'iron-rhino', count: 1 },
            { id: 'rhino-calf', count: 3 }
        ]);
    });

    it('leaves out conjurations it has no card data for', function () {
        expect(db.deriveConjurations(['summon-mist-spirit'], cardsById)).toEqual([]);
    });

    describe('cardDiceNeeds', function () {
        it('counts class and power dice of each magic, leaving out basic', function () {
            const card = {
                magicCost: {
                    'ceremonial:power': 1,
                    'ceremonial:class': 1,
                    'natural:class': 1,
                    basic: 1
                }
            };

            expect(db.cardDiceNeeds(card)).toEqual({ ceremonial: 2, natural: 1 });
        });

        it('leaves out parallel costs', function () {
            const card = { magicCost: { 'ceremonial:power / sympathy:power': 1, basic: 1 } };

            expect(db.cardDiceNeeds(card)).toEqual({});
        });

        it('takes the larger of the cost and the effect cost for each magic', function () {
            const card = {
                magicCost: { 'natural:class': 1 },
                effectMagicCost: { 'natural:power': 2, 'time:class': 1 }
            };

            expect(db.cardDiceNeeds(card)).toEqual({ natural: 2, time: 1 });
        });

        it('needs nothing for a card with no magic cost', function () {
            expect(db.cardDiceNeeds({ cost: ['[[main]]'] })).toEqual({});
        });
    });

    describe('changeDiceCount', function () {
        const pool = [
            { magic: 'charm', count: 5 },
            { magic: 'natural', count: 3 }
        ];

        it('adds dice of a magic, new or already in the pool', function () {
            expect(db.changeDiceCount(pool, 'natural', 1)).toEqual([
                { magic: 'charm', count: 5 },
                { magic: 'natural', count: 4 }
            ]);
            expect(db.changeDiceCount(pool, 'time', 1)).toEqual([
                ...pool,
                { magic: 'time', count: 1 }
            ]);
        });

        it('adds no more dice than there is room for', function () {
            expect(db.changeDiceCount(pool, 'time', 5)).toEqual([
                ...pool,
                { magic: 'time', count: 2 }
            ]);

            const full = [{ magic: 'charm', count: 10 }];
            expect(db.changeDiceCount(full, 'time', 1)).toBe(full);
        });

        it('takes dice away, dropping a magic that reaches 0', function () {
            expect(db.changeDiceCount(pool, 'charm', -1)).toEqual([
                { magic: 'charm', count: 4 },
                { magic: 'natural', count: 3 }
            ]);
            expect(db.changeDiceCount(pool, 'natural', -5)).toEqual([{ magic: 'charm', count: 5 }]);
            expect(db.changeDiceCount(pool, 'time', -1)).toBe(pool);
        });
    });

    describe('addCardDice', function () {
        const card = { magicCost: { 'charm:class': 2, 'time:power': 1, basic: 1 } };

        it('adds the dice the card needs that the pool lacks', function () {
            expect(db.addCardDice([{ magic: 'charm', count: 1 }], card)).toEqual([
                { magic: 'charm', count: 2 },
                { magic: 'time', count: 1 }
            ]);
        });

        it('adds nothing the pool already has', function () {
            const pool = [
                { magic: 'charm', count: 3 },
                { magic: 'time', count: 1 }
            ];

            expect(db.addCardDice(pool, card)).toBe(pool);
        });

        it('stops when the pool is full', function () {
            expect(db.addCardDice([{ magic: 'natural', count: 9 }], card)).toEqual([
                { magic: 'natural', count: 9 },
                { magic: 'charm', count: 1 }
            ]);
        });
    });

    describe('buildDeck', function () {
        const draft = (fields) => ({
            name: 'Deck',
            phoenixborn: 'aradel-summergaard',
            cards: [],
            dicepool: [],
            notes: '',
            ...fields
        });

        it('keeps fields the editor does not change, and drops the old status', function () {
            const base = {
                _id: 'abc',
                listClass: 'x',
                mode: undefined,
                status: { legalToPlay: true }
            };
            const deck = db.buildDeck(base, draft({ name: 'New name' }), cardsById);

            expect(deck._id).toBe('abc');
            expect(deck.listClass).toBe('x');
            expect(deck.name).toBe('New name');
            expect(deck.status).toBeUndefined();
            expect(deck.phoenixborn).toEqual([{ id: 'aradel-summergaard', count: 1 }]);
        });

        it('works out the conjurations', function () {
            const deck = db.buildDeck(
                {},
                draft({ cards: [{ id: 'summon-blue-jaguar', count: 3, ff: false }] }),
                cardsById
            );

            expect(deck.conjurations).toEqual([{ id: 'blue-jaguar', count: 2 }]);
        });

        it("adds a chimera's behaviour and ultimate cards", function () {
            const deck = db.buildDeck(
                { mode: 'chimera' },
                draft({ phoenixborn: 'corpse-of-viros' }),
                cardsById
            );

            expect(deck.behaviour).toEqual([{ id: 'viros-behaviour', count: 1 }]);
            expect(deck.ultimate).toEqual([{ id: 'viros-ultimate', count: 1 }]);
        });
    });

    describe('hydrateDeck', function () {
        const fullDeck = () => ({
            phoenixborn: [{ id: 'aradel-summergaard', count: 1 }],
            cards: [
                { id: 'molten-gold', count: 3, ff: true },
                { id: 'summon-blue-jaguar', count: 3 },
                ...Array.from({ length: 8 }, (_, i) => ({ id: 'filler-' + i, count: 3 }))
            ],
            conjurations: [{ id: 'blue-jaguar', count: 2 }],
            dicepool: [{ magic: 'charm', count: 10 }]
        });

        it('adds card data to each entry without changing the deck it was given', function () {
            const deck = fullDeck();
            const hydrated = db.hydrateDeck(deck, cardsById);

            expect(hydrated.cards[0].card.name).toBe('Molten Gold');
            expect(hydrated.cards[0].ff).toBe(true);
            expect(hydrated.cards[1].phoenixborn).toBe('Aradel Summergaard');
            expect(deck.cards[0].card).toBeUndefined();
        });

        it('gives the same result for a deck that is already hydrated', function () {
            const once = db.hydrateDeck(fullDeck(), cardsById);

            expect(db.hydrateDeck(once, cardsById)).toEqual(once);
        });

        it('gives an empty status without card data', function () {
            expect(db.hydrateDeck(fullDeck(), {}).status).toEqual({});
        });

        it('gives each entry an empty card without card data, and the real one when it arrives', function () {
            // the deck lists read entry.card of decks that arrive before the card data
            for (const noCards of [{}, undefined]) {
                const early = db.hydrateDeck(fullDeck(), noCards);

                expect(early.cards.every((c) => c.card)).toBe(true);
                expect(early.phoenixborn[0].card).toEqual({});
                expect(early.conjurations[0].card).toEqual({});
                expect(db.hydrateDeck(early, cardsById)).toEqual(
                    db.hydrateDeck(fullDeck(), cardsById)
                );
            }
        });

        it('passes a legal deck', function () {
            expect(db.hydrateDeck(fullDeck(), cardsById).status).toEqual({
                basicRules: true,
                cardCount: 30,
                legalCardCount: 30,
                phoenixbornCount: 1,
                maxThree: true,
                legalToPlay: true,
                hasConjurations: true,
                uniques: true,
                tenDice: true,
                aspectCheck: true,
                playerCards: true,
                firstFiveCount: 1,
                firstFive: true
            });
        });

        it('warns about more than five first five cards, but still passes the deck', function () {
            const deck = fullDeck();
            deck.cards.forEach((c) => (c.ff = true));
            const status = db.hydrateDeck(deck, cardsById).status;

            expect(status.firstFiveCount).toBe(10);
            expect(status.firstFive).toBe(false);
            expect(status.legalToPlay).toBe(true);
        });

        it('fails a deck missing a conjuration', function () {
            const deck = fullDeck();
            deck.conjurations = [];
            const status = db.hydrateDeck(deck, cardsById).status;

            expect(status.hasConjurations).toBe(false);
            expect(status.legalToPlay).toBe(false);
        });

        it("fails a deck with another phoenixborn's unique cards", function () {
            const deck = fullDeck();
            deck.phoenixborn = [{ id: 'coal-roarkwin', count: 1 }];
            deck.conjurations.push({ id: 'ember-heart', count: 1 });
            const status = db.hydrateDeck(deck, cardsById).status;

            expect(status.uniques).toBe(false);
            expect(status.legalToPlay).toBe(false);
        });

        it('fails a deck with more than three copies, or the wrong number of cards or dice', function () {
            const deck = fullDeck();
            deck.cards[0].count = 4;
            deck.dicepool = [{ magic: 'charm', count: 9 }];
            const status = db.hydrateDeck(deck, cardsById).status;

            expect(status.maxThree).toBe(false);
            expect(status.cardCount).toBe(31);
            expect(status.basicRules).toBe(false);
            expect(status.tenDice).toBe(false);
        });

        for (const deckType of ['chimera', 'dragonborn']) {
            it(`fails a player deck with a ${deckType} card`, function () {
                const cards = {
                    ...cardsById,
                    aspect: { stub: 'aspect', name: 'Aspect', type: 'Aspect', deckType }
                };
                const deck = fullDeck();
                deck.cards[0] = { id: 'aspect', count: 3 };
                const status = db.hydrateDeck(deck, cards).status;

                expect(status.basicRules).toBe(true);
                expect(status.playerCards).toBe(false);
                expect(status.legalToPlay).toBe(false);
            });
        }

        it('copes with a deck with no phoenixborn', function () {
            const deck = fullDeck();
            deck.phoenixborn = [];
            const status = db.hydrateDeck(deck, cardsById).status;

            expect(status.phoenixbornCount).toBe(0);
            expect(status.legalToPlay).toBe(false);
        });
    });

    it('starts a new chimera deck with its rage dice', function () {
        expect(db.newDeck(true).dicepool).toEqual([{ magic: 'rage', count: 5 }]);
        expect(db.newDeck(true).mode).toBe('chimera');
        expect(db.newDeck(false).phoenixborn).toEqual([{ id: 'aradel-summergaard', count: 1 }]);
    });
});
