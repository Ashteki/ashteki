const BotChoicePolicy = require('../../../server/game/solo/BotChoicePolicy');

describe('Bot choice policy', function () {
    beforeEach(function () {
        this.bot = { name: 'bot' };
        this.human = { name: 'human' };
        this.policy = new BotChoicePolicy(this.bot);
        const card = (name, controller, size) => ({
            name,
            controller,
            attack: size,
            life: size,
            tokens: {}
        });
        this.botSmall = card('bot small', this.bot, 1);
        this.botBig = card('bot big', this.bot, 3);
        this.humanSmall = card('human small', this.human, 1);
        this.humanBig = card('human big', this.human, 3);
        this.cards = [this.botSmall, this.humanSmall, this.botBig, this.humanBig];
        this.rank = (originAction) =>
            this.policy
                .rankCards({ properties: { originAction } }, this.cards)
                .map((r) => ({ name: r.card.name, positive: r.score > 0 }));
    });

    it('aims harmful effects at the most valuable opposing card', function () {
        expect(this.rank({ name: 'damage' })).toEqual([
            { name: 'human big', positive: true },
            { name: 'human small', positive: true },
            { name: 'bot small', positive: false },
            { name: 'bot big', positive: false }
        ]);
    });

    it('aims helpful effects at its own most valuable card', function () {
        expect(this.rank({ name: 'unexhaust' })[0]).toEqual({ name: 'bot big', positive: true });
        expect(this.rank({ name: 'heal' })[0].name).toBe('bot big');
    });

    it('prefers its own cards that have the tokens a removal takes away', function () {
        this.botSmall.tokens = { damage: 1 };
        expect(this.rank({ name: 'removeToken', type: 'damage' }).slice(0, 2)).toEqual([
            { name: 'bot small', positive: true },
            { name: 'bot big', positive: true }
        ]);
    });

    it('treats adding damage or exhaustion as harmful and status as helpful', function () {
        expect(this.rank({ name: 'addToken', type: 'exhaustion' })[0].name).toBe('human big');
        expect(this.rank({ name: 'addToken', type: 'status' })[0].name).toBe('bot big');
    });

    it('scores unknown effects as zero, so it selects only what the prompt requires', function () {
        expect(this.rank({ name: 'reveal' }).every((r) => !r.positive)).toBe(true);
        expect(this.rank(undefined).every((r) => !r.positive)).toBe(true);
    });

    it('prefers a real choice over Cancel or Done', function () {
        const button = this.policy.chooseButton([
            { text: 'Cancel', arg: 'cancel' },
            { text: 'Heal', arg: 0 }
        ]);
        expect(button.text).toBe('Heal');
    });
});
