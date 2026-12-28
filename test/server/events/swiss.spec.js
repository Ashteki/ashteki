const { pairSwiss } = require('../../../server/events/swiss');
const { standingsOf } = require('../../../server/events/standings');

// random numbers that are the same each time
function makeRandom(seed) {
    let state = seed;
    return () => {
        state = (state * 1103515245 + 12345) % 2147483648;
        return state / 2147483648;
    };
}

// Plays a whole event and returns its rounds, checking each one
function playEvent(count, rounds, random) {
    const players = Array.from({ length: count }, (_, i) => ({ id: `p${i}`, username: `p${i}` }));
    const matches = [];
    const meetings = [];
    const byes = new Set();
    for (let i = 0; i < rounds; i++) {
        const standings = standingsOf(players, matches).map(({ id, wins }) => ({
            id,
            wins,
            hadBye: byes.has(id)
        }));
        const pairs = pairSwiss(standings, meetings, random);
        expect(pairs.flat().sort()).toEqual(players.map(({ id }) => id).sort());
        expect(pairs.filter((pair) => pair.length === 1).length).toBe(count % 2);
        for (const pair of pairs) {
            const winner = pair[Math.floor(random() * pair.length)];
            matches.push({
                players: pair,
                bye: pair.length === 1,
                result: { type: 'played', winner, bloodPoints: { winner: 25, loser: 5 } }
            });
            if (pair.length === 1) {
                expect(byes.has(pair[0])).withContext('a second bye').toBe(false);
                byes.add(pair[0]);
            } else {
                meetings.push(pair);
            }
        }
    }

    return meetings;
}

describe('Swiss pairing', function () {
    it('has no rematches or second byes in a whole event of any size', function () {
        const random = makeRandom(7);
        for (let count = 3; count <= 40; count++) {
            const rounds = [4, 8, 16, 32].findIndex((most) => count <= most);
            const meetings = playEvent(count, rounds < 0 ? 6 : rounds + 2, random);
            const met = new Set(meetings.map((pair) => [...pair].sort().join()));
            expect(met.size).withContext(`${count} players`).toBe(meetings.length);
        }
    });

    it('pairs those with the same record, the best first', function () {
        const players = [2, 2, 1, 1, 1, 1, 0, 0].map((wins, i) => ({ id: `p${i}`, wins }));
        const winsOf = (id) => players.find((player) => player.id === id).wins;
        const pairs = pairSwiss(players, [['p0', 'p6']], makeRandom(1));

        expect(pairs.map((pair) => pair.map(winsOf))).toEqual([
            [2, 2],
            [1, 1],
            [1, 1],
            [0, 0]
        ]);
    });

    it('pairs across records rather than have a rematch', function () {
        const players = [1, 1, 0, 0].map((wins, i) => ({ id: `p${i}`, wins }));
        const pairs = pairSwiss(players, [['p0', 'p1']], makeRandom(1));

        expect(pairs.some((pair) => pair.includes('p0') && pair.includes('p1'))).toBe(false);
    });

    it('has a rematch only when there is no other way', function () {
        const players = ['a', 'b'].map((id) => ({ id, wins: 0 }));
        expect(
            pairSwiss(players, [['a', 'b']])
                .flat()
                .sort()
        ).toEqual(['a', 'b']);
    });

    it('gives the bye to the weakest who has not had one', function () {
        const players = [
            { id: 'a', wins: 2 },
            { id: 'b', wins: 1 },
            { id: 'c', wins: 1 },
            { id: 'd', wins: 1 },
            { id: 'e', wins: 0, hadBye: true }
        ];
        expect(pairSwiss(players, [['a', 'c']], makeRandom(3)).at(-1)).toEqual(['d']);
    });

    it('gives the first bye at random', function () {
        const players = ['a', 'b', 'c'].map((id) => ({ id, wins: 0 }));
        const byes = new Set();
        for (let i = 0; i < 60; i++) {
            byes.add(pairSwiss(players, [], makeRandom(i * 7919 + 1)).at(-1)[0]);
        }
        expect(byes.size).toBe(3);
    });
});
