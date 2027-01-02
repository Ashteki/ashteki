const wrapped = require('../../../server/api/wrapped');
const YearReviewService = require('../../../server/services/YearReviewService');

describe('GET /api/wrapped/:year', function () {
    beforeEach(function () {
        const saved = [
            { year: 2026, username: 'ann', games: 5 },
            { year: 2026, username: 'bob', games: 7 },
            { year: 2026, username: null, games: 12 }
        ];
        const findOne = async ({ year, username }) =>
            saved.find((review) => review.year === year && review.username === username) || null;
        const yearReviewService = new YearReviewService({}, { collection: () => ({ findOne }) });
        let route;
        wrapped.init({ get: (path, ...handlers) => (route = handlers) }, { yearReviewService });
        this.handlers = route;
        this.ask = async (year, username) => {
            const res = jasmine.createSpyObj('res', ['send']);
            await route.at(-1)({ params: { year }, query: {}, user: { username } }, res, fail);
            return res.send.calls.mostRecent().args[0];
        };
    });

    it("gives the user's own year and the site's", async function () {
        const { review, community } = await this.ask('2026', 'ann');

        expect(review.games).toBe(5);
        expect(community.games).toBe(12);
    });

    it('gives null for what there is none of', async function () {
        expect((await this.ask('2026', 'cat')).review).toBeNull();
        expect(await this.ask('2025', 'ann')).toEqual({
            success: true,
            review: null,
            community: null
        });
    });

    it('asks for a login first', function () {
        expect(this.handlers.length).toBe(2);
    });
});
