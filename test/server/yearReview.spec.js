const { cardFinder, gameFacts, yearReviews } = require('../../server/yearReview');
const { makeReviews, parseArgs, saveReviews } = require('../../server/scripts/game/yearReviews');

const cards = [
    { name: 'Jessa Na Ni', type: 'Phoenixborn', life: 16 },
    { name: 'Aradel Summergaard', type: 'Phoenixborn', life: 16 },
    { name: 'Blood Chains', type: 'Action Spell' },
    { name: 'Summon Iron', type: 'Ready Spell' },
    { name: 'Summon Iron Rhino', type: 'Ready Spell' },
    { name: 'Return to Soil', type: 'Reaction Spell' }
];

let nextId = 0;
// a game between me and a player, won by me unless the changes say otherwise
function makeGame({ me = {}, them = {}, ...changes } = {}) {
    const startedAt = changes.startedAt || new Date('2026-03-04T12:00:00Z');
    return {
        gameId: `game${++nextId}`,
        startedAt,
        finishedAt: new Date(startedAt.getTime() + 30 * 60000),
        gameType: 'casual',
        winner: 'me',
        winReason: 'damage',
        round: 4,
        solo: false,
        chat: '',
        players: [
            { name: 'them', deck: 'Aradel Summergaard', deckid: 'd2', wounds: 16, ...them },
            { name: 'me', deck: 'Jessa Na Ni', deckid: 'd1', deckName: 'Burn', wounds: 3, ...me }
        ],
        ...changes
    };
}

const day = (n) => new Date(Date.UTC(2026, 0, n, 12));
const review = (games) =>
    yearReviews(games.map((game) => gameFacts(game, cardFinder(cards))).filter(Boolean), cards);
const mine = (games) => review(games).players.get('me');

describe('year in review', function () {
    describe('cards and attacks from the chat', function () {
        beforeEach(function () {
            this.facts = (chat, names = {}) => {
                const facts = gameFacts(
                    makeGame({
                        chat,
                        me: names.me,
                        them: names.them,
                        winner: names.winner || 'me'
                    }),
                    cardFinder(cards)
                );
                return facts.players[1];
            };
        });

        it('counts plays with and without dice, and with text after the card', function () {
            const { plays } = this.facts(
                [
                    'me plays Summon Iron Rhino',
                    'natural class die,ceremonial class die: me plays Blood Chains',
                    'natural class die : me plays Return to Soil to cancel Blood Chains',
                    'me plays Blood Chains',
                    'them plays Summon Iron',
                    'me uses Summon Iron Rhino'
                ].join('\n')
            );

            expect(plays).toEqual({
                'Summon Iron Rhino': 1,
                'Blood Chains': 2,
                'Return to Soil': 1
            });
        });

        it("leaves out what isn't a known card", function () {
            expect(this.facts('me plays Secret Card').plays).toEqual({});
        });

        it("isn't confused by a name that ends with the player's", function () {
            expect(this.facts('not-me plays Blood Chains\nnotme plays Blood Chains').plays).toEqual(
                {}
            );
        });

        it('counts attacks, and those on the Phoenixborn', function () {
            const facts = this.facts(
                [
                    'me attacks Aradel Summergaard with 2 units: Iron Rhino (1), Iron Rhino (2)',
                    'me attacks Butterfly Monk (3) with 1 units: Iron Rhino (1)',
                    'them attacks Jessa Na Ni with 1 units: Butterfly Monk (3)'
                ].join('\n')
            );

            expect(facts.attacks).toBe(2);
            expect(facts.faceAttacks).toBe(1);
        });
    });

    it("takes the round from the chat when the record doesn't have it", function () {
        const roundOf = (changes) => gameFacts(makeGame(changes), cardFinder(cards)).round;
        const chat = 'Round 1\nme plays Blood Chains\nRound 2\nEnd of round 2';

        expect(roundOf({ round: undefined, chat })).toBe(2);
        expect(roundOf({ round: 5, chat })).toBe(5);
        expect(roundOf({ round: undefined })).toBeUndefined();
    });

    it('leaves out games without a winner, agreed ones and those no person played', function () {
        const bots = { them: { name: 'Bound Soul' }, me: { botProfile: 'default' } };
        const { players, community } = review([
            makeGame({ winner: undefined }),
            makeGame({ winReason: 'Agreement' }),
            makeGame({ ...bots, solo: true })
        ]);

        expect(players.size).toBe(0);
        expect(community.games).toBe(0);
    });

    it('counts games, wins, leagues and the longest streak in order of time', function () {
        const result = mine([
            makeGame({ startedAt: day(5), gameType: 'competitive', label: 'PHX' }),
            makeGame({ startedAt: day(1) }),
            makeGame({ startedAt: day(3), winner: 'them' }),
            makeGame({ startedAt: day(4) }),
            makeGame({ startedAt: day(5), pairing: { tournament: 'cup' } })
        ]);

        expect(result).toEqual(
            jasmine.objectContaining({
                games: 5,
                wins: 4,
                losses: 1,
                winRate: 80,
                ranked: { games: 1, wins: 1 },
                leagues: { phx: { games: 1, wins: 1 }, ffl: { games: 0, wins: 0 } },
                tournaments: { games: 1, wins: 1 },
                longestStreak: 3,
                daysPlayed: 4,
                busiestDay: { date: '2026-01-05', games: 2 },
                minutes: 150
            })
        );
        expect(result.months[0]).toBe(5);
    });

    it('keeps games against the computer apart', function () {
        const { players, community } = review([
            makeGame({ winner: 'them' }),
            makeGame({ solo: true, them: { name: 'Chimera' } }),
            makeGame({ solo: true, them: { name: 'Bound Soul', botProfile: 'default' } })
        ]);
        const result = players.get('me');

        expect([...players.keys()].sort()).toEqual(['me', 'them']);
        expect(result.games).toBe(1);
        expect(result.wins).toBe(0);
        expect(result.solo.games).toBe(2);
        expect(result.solo.wins).toBe(2);
        expect(community.games).toBe(1);
        expect(community.soloGames).toBe(2);
    });

    it('has figures for a player with only games against the computer', function () {
        const result = mine([makeGame({ solo: true, them: { name: 'Chimera' } })]);

        expect(result.games).toBe(0);
        expect(result.winRate).toBeUndefined();
        expect(result.longestGame).toBeUndefined();
        expect(result.gamesRank).toBeUndefined();
        expect(result.solo.games).toBe(1);
    });

    it('finds the longest game, the fastest win and the closest', function () {
        const lasting = (minutes, changes) => {
            const game = makeGame(changes);
            return { ...game, finishedAt: new Date(game.startedAt.getTime() + minutes * 60000) };
        };
        const concession = lasting(1, { winReason: 'concede', me: { wounds: 15 } });
        const fast = lasting(12);
        const close = lasting(40, { me: { wounds: 14 } });
        const long = lasting(70, { winner: 'them', me: { wounds: 16 } });
        const leftOpen = lasting(3000, { winner: 'them' });
        const result = mine([concession, fast, close, long, leftOpen]);

        expect(result.fastestWin.gameId).toBe(fast.gameId);
        expect(result.closestWin.gameId).toBe(close.gameId);
        expect(result.closestWin.lifeLeft).toBe(2);
        expect(result.longestGame.gameId).toBe(long.gameId);
        expect(result.minutes).toBe(123);
    });

    it('finds the rival, the nemesis and the most beaten', function () {
        const against = (name, games, wins) =>
            Array.from({ length: games }, (_, i) =>
                makeGame({ them: { name }, winner: i < wins ? 'me' : name })
            );
        const { opponents } = mine([
            ...against('rival', 6, 4),
            ...against('nemesis', 5, 1),
            ...against('once', 1, 0)
        ]);

        expect(opponents.different).toBe(3);
        expect(opponents.rival).toEqual({ name: 'rival', games: 6, wins: 4 });
        expect(opponents.nemesis.name).toBe('nemesis');
        expect(opponents.mostBeaten.name).toBe('rival');
    });

    it('wants enough games for the best Phoenixborn', function () {
        const aradel = { deck: 'Aradel Summergaard' };
        const few = mine([makeGame(), makeGame({ me: aradel })]);
        const enough = mine([
            makeGame({ me: aradel }),
            ...Array.from({ length: 5 }, (_, i) => makeGame({ winner: i ? 'me' : 'them' }))
        ]);

        expect(few.phoenixborn.best).toBeUndefined();
        expect(enough.phoenixborn.best).toEqual({ name: 'Jessa Na Ni', games: 5, wins: 4 });
    });

    it('counts decks by id, under their latest name', function () {
        const { decks } = mine([
            makeGame({ startedAt: day(2), me: { deckName: 'New name' } }),
            makeGame({ startedAt: day(1), me: { deckName: 'Old name' } }),
            makeGame({ me: { deckid: 'd3', deckName: 'New name' } })
        ]);

        expect(decks.different).toBe(2);
        expect(decks.top[0]).toEqual({ name: 'New name', games: 2, wins: 2 });
    });

    it('picks as signature the card others play less, not the one played most', function () {
        const chat = [
            'me plays Blood Chains',
            'me plays Blood Chains',
            'them plays Blood Chains',
            'me plays Return to Soil'
        ].join('\n');
        const { cards: played } = mine(Array.from({ length: 5 }, () => makeGame({ chat })));

        expect(played.top[0]).toEqual({ name: 'Blood Chains', plays: 10, games: 5 });
        expect(played.signature.name).toBe('Return to Soil');
    });

    it('ranks players by games, and by games with a Phoenixborn', function () {
        const { players } = review([
            makeGame(),
            makeGame({ them: { name: 'other', deck: 'Jessa Na Ni' } })
        ]);

        expect(players.get('me').gamesRank).toEqual({ rank: 1, of: 3 });
        expect(players.get('them').gamesRank).toEqual({ rank: 2, of: 3 });
        expect(players.get('other').gamesRank).toEqual({ rank: 2, of: 3 });
        expect(players.get('me').phoenixborn.top[0].rank).toEqual({ rank: 1, of: 2 });
    });

    it("has no players' names or unknown Phoenixborn in the community's", function () {
        const { community } = review([makeGame({ them: { deck: 'Unreleased One' } })]);

        expect(community.players).toBe(2);
        expect(community.phoenixborn).toEqual([{ name: 'Jessa Na Ni', games: 1, wins: 1 }]);
        expect(JSON.stringify(community)).not.toMatch(/"(me|them)"/);
    });

    describe('script', function () {
        it('reads its arguments', function () {
            expect(parseArgs(['2026'])).toEqual({ year: 2026, write: false });
            expect(parseArgs(['2026', '--player', 'me', '--write'])).toEqual({
                year: 2026,
                player: 'me',
                write: true
            });
            expect(() => parseArgs([])).toThrowError(/Which year/);
            expect(() => parseArgs(['2026', '--wirte'])).toThrowError(/--wirte/);
        });

        it("reads the year's games", async function () {
            const find = jasmine.createSpy('find').and.returnValue([makeGame()]);
            const { players } = await makeReviews({ collection: () => ({ find }) }, 2026, cards);

            expect(find.calls.mostRecent().args[0].startedAt).toEqual({
                $gte: new Date('2026-01-01T00:00:00Z'),
                $lt: new Date('2027-01-01T00:00:00Z')
            });
            expect(players.size).toBe(2);
        });

        it("saves a document a player and the site's, and removes older ones", async function () {
            const collection = jasmine.createSpyObj('yearReviews', {
                createIndex: Promise.resolve(),
                bulkWrite: Promise.resolve(),
                deleteMany: Promise.resolve()
            });
            const now = new Date('2027-01-02');
            const count = await saveReviews(
                { collection: () => collection },
                2026,
                review([makeGame()]),
                now
            );

            const names = collection.bulkWrite.calls
                .mostRecent()
                .args[0].map(({ replaceOne }) => replaceOne.replacement.username);
            expect(count).toBe(3);
            expect(names).toEqual([null, 'them', 'me']);
            expect(collection.deleteMany).toHaveBeenCalledOnceWith({
                year: 2026,
                generatedAt: { $lt: now }
            });
        });

        it('leaves saved reviews alone when there are no games', async function () {
            const collection = jasmine.createSpy('collection');

            await expectAsync(saveReviews({ collection }, 2026, review([]))).toBeRejected();
            expect(collection).not.toHaveBeenCalled();
        });
    });
});
