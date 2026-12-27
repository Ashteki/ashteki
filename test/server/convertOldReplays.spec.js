const { convertAll } = require('../../server/scripts/game/convertOldReplays');
const { unpackReplay, expandReplay } = require('../../server/replayFormat');

const matches = (doc, filter) =>
    Object.entries(filter).every(([key, want]) => {
        if (want?.$in) {
            return want.$in.includes(doc[key]);
        }

        return want?.$ne ? doc[key] !== want.$ne : doc[key] === want;
    });

// the few collection methods the script uses, over a list
class FakeCollection {
    constructor(docs) {
        this.docs = docs;
    }

    async distinct(key) {
        return [...new Set(this.docs.map((doc) => doc[key]))];
    }

    find(filter) {
        return { toArray: async () => this.docs.filter((doc) => matches(doc, filter)) };
    }

    async findOne(filter) {
        return this.docs.find((doc) => matches(doc, filter)) || null;
    }

    async replaceOne(filter, doc) {
        this.docs = this.docs.filter((d) => !matches(d, filter)).concat({ _id: 'new', ...doc });
    }

    async updateOne(filter, { $set }) {
        Object.assign(await this.findOne(filter), $set);
    }

    async deleteMany(filter) {
        this.docs = this.docs.filter((doc) => !matches(doc, filter));
    }
}

const step = (gameId, n) => ({
    _id: `${gameId}-${n}`,
    gameId,
    timeStamp: new Date(2026, 0, 1, 0, 0, n),
    username: 'a',
    tag: `tag${n}`,
    state: { id: gameId, round: n, players: { a: { dice: [{ uuid: 'd1', exhausted: n > 1 }] } } }
});

describe('convertOldReplays', function () {
    beforeEach(function () {
        this.log = [];
        this.convert = (docs, options) => {
            this.replays = new FakeCollection(docs);
            return convertAll(this.replays, { log: (line) => this.log.push(line), ...options });
        };
    });

    it('writes nothing in a dry run, the default', async function () {
        const docs = [step('g1', 1), step('g1', 2)];
        const total = await this.convert(docs);

        expect(total).toEqual(jasmine.objectContaining({ games: 1, failed: 0, steps: 2 }));
        expect(this.replays.docs).toBe(docs);
    });

    it('replaces each game with one document, its steps in the order made', async function () {
        const total = await this.convert(
            [step('g1', 1), step('g2', 1), step('g1', 3), step('g1', 2)],
            { write: true }
        );

        expect(total.games).toBe(2);
        expect(this.replays.docs.length).toBe(2);
        const saved = this.replays.docs.find((doc) => doc.gameId === 'g1');
        expect(saved).toEqual(
            jasmine.objectContaining({ format: 'deltas', steps: 3, converted: true })
        );
        expect(saved.timeStamp).toEqual(step('g1', 3).timeStamp);
        expect(expandReplay(unpackReplay(saved.data))).toEqual(
            [1, 2, 3].map((n) => {
                const { gameId, tag, state } = step('g1', n);
                return { gameId, tag, state };
            })
        );
    });

    it('leaves new replays and games it cannot convert as they are', async function () {
        const played = { _id: 'n', gameId: 'new', format: 'deltas', data: Buffer.from('x') };
        const both = { ...played, _id: 'b', gameId: 'both' };
        const docs = [played, both, step('both', 1), { ...step('bad', 1), state: null }];
        const total = await this.convert(docs, { write: true });

        expect(total).toEqual(jasmine.objectContaining({ games: 0, failed: 2 }));
        expect(this.replays.docs).toEqual(docs);
    });

    it('keeps the old steps if the saved replay is not what was written', async function () {
        spyOn(FakeCollection.prototype, 'replaceOne').and.callFake(async function (filter, doc) {
            this.docs.push({ ...doc, data: Buffer.from('damaged') });
        });
        const total = await this.convert([step('g1', 1), step('g1', 2)], { write: true });

        expect(total.failed).toBe(1);
        expect(this.replays.docs.filter((doc) => doc.state).length).toBe(2);
    });

    it('goes on from where it was stopped', async function () {
        const unchecked = { _id: 'u', gameId: 'g1', format: 'deltas', converted: false };
        const checked = { _id: 'c', gameId: 'g2', format: 'deltas', converted: true };
        await this.convert([unchecked, step('g1', 1), checked, step('g2', 2)], { write: true });

        expect(this.replays.docs.length).toBe(2);
        expect(this.replays.docs.find((doc) => doc.gameId === 'g1').steps).toBe(1);
        expect(this.replays.docs).toContain(checked);
    });
});
