describe("a tournament's rounds, for its pages", function () {
    beforeAll(async function () {
        this.rounds = await import('../../client/tournamentRounds.mjs');
    });

    it('suggests as many as the rules have', function () {
        const counts = [2, 3, 4, 5, 8, 9, 16, 17, 32, 33, 60];
        expect(counts.map(this.rounds.suggestedRounds)).toEqual([1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
        expect(this.rounds.cutSizes(3)).toEqual([]);
        expect(this.rounds.cutSizes(9)).toEqual([4, 8]);
    });

    it('counts the players it began with, as some drop out', function () {
        const rounds = [
            { matches: [{ players: ['a', 'b'] }, { players: ['c'] }] },
            { matches: [{ players: ['a', 'b'] }] }
        ];
        expect(this.rounds.startingPlayers([], 5)).toBe(5);
        expect(this.rounds.startingPlayers(rounds, 2)).toBe(3);
        expect(this.rounds.startingPlayers(rounds, 4)).toBe(4);
    });

    it('says who won once it has finished', function () {
        const { winnerOf } = this.rounds;
        const swiss = [{ username: 'a', wins: 3 }];
        const cut = (cutWins) => [{ username: 'b', wins: 2, cutWins }];

        expect(winnerOf({ status: 'running' }, swiss)).toBeUndefined();
        expect(winnerOf({ status: 'finished' }, swiss)).toBe('a');
        expect(winnerOf({ status: 'finished' }, [])).toBeUndefined();
        expect(winnerOf({ status: 'finished' }, [{ username: 'a', wins: 0 }])).toBeUndefined();
        expect(winnerOf({ status: 'finished' }, cut(2), 4)).toBe('b');
        // finished without its final
        expect(winnerOf({ status: 'finished' }, cut(1), 4)).toBeUndefined();
    });

    it('knows what comes next', function () {
        const { nextStep } = this.rounds;
        const round = (stage, closedAt, count) => ({ stage, closedAt, matches: Array(count) });

        expect(nextStep([])).toBe('swiss');
        expect(nextStep([round('swiss', null, 4)])).toBe('close');
        expect(nextStep([round('swiss', 'x', 4)])).toBe('swiss');
        expect(nextStep([round('cut', 'x', 2)])).toBe('cut');
        expect(nextStep([round('cut', 'x', 1)])).toBe('done');
    });

    it('swaps two players, a bye too', function () {
        const pairs = [['a', 'b'], ['c', 'd'], ['e']];
        expect(this.rounds.swapPlayers(pairs, 'a', 'e')).toEqual([['e', 'b'], ['c', 'd'], ['a']]);
    });

    it('finds rematches', function () {
        const met = [['a', 'b']];
        expect(this.rounds.haveMet(met, ['b', 'a'])).toBe(true);
        expect(this.rounds.haveMet(met, ['a', 'c'])).toBe(false);
        expect(this.rounds.haveMet(met, ['a'])).toBe(false);
    });

    it('puts results and rounds in words', function () {
        const { resultText, roundName } = this.rounds;
        const played = { result: { type: 'played', bloodPoints: { winner: 25, loser: 8 } } };

        expect(resultText(played)).toBe('25 – 8');
        expect(resultText({ result: { type: 'forfeit' } })).toBe('By forfeit');
        expect(resultText({}, true)).toBe('To play');
        expect(resultText({ bye: true })).toBe('Bye');
        expect(roundName({ number: 2, stage: 'swiss', matches: [1] })).toBe('Round 2');
        expect(roundName({ number: 5, stage: 'cut', matches: [1, 2] })).toBe('Semi-finals');
    });
});
