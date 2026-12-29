const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const BotChoicePolicy = require('../../../server/game/solo/BotChoicePolicy');
const { getProfile } = require('../../../server/game/solo/BotProfile');

describe('Bot payoff costs', function () {
    beforeEach(function () {
        this.start = ({ opposing = [], mine = ['ember-heart'], bot = {}, player1 = {} }) => {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'victoria-glassfire',
                    inPlay: opposing,
                    dicepool: ['ceremonial'],
                    ...player1
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile: 'default',
                    phoenixborn: 'rin-northfell',
                    inPlay: mine,
                    hand: ['shattering-fist'],
                    archives: ['ice-buff', 'ice-buff', 'fire-adaptation'],
                    dicepool: ['natural', 'natural'],
                    ...bot
                }
            });
            this.bot = this.player2.player;
        };
        this.attach = (id, unit) => {
            const card = [...this.bot.archives, ...this.player1.player.hand].find(
                (c) => c.id === id
            );
            this.player1.attachUpgrade(card, unit);
            return card;
        };
        this.scoreOf = (card, profile = 'default') => {
            this.bot.profile = getProfile(profile);
            const action = this.bot.getAllActions().find((a) => a.card === card);
            expect(action).toBeDefined();
            return new BotActionScorer(this.bot).score(action);
        };
    });

    describe('Shattering Fist discarding a helpful alteration', function () {
        it('is not worth playing with only a concealed unit opposing', function () {
            this.start({ opposing: ['stormwind-sniper'] });
            this.attach('ice-buff', this.emberHeart);
            expect(this.scoreOf(this.shatteringFist)).toBeLessThan(0);
            expect(this.scoreOf(this.shatteringFist, 'payoffIgnored')).toBeGreaterThan(0);
        });

        it('is not worth playing with no unit opposing', function () {
            this.start({});
            this.attach('ice-buff', this.emberHeart);
            expect(this.scoreOf(this.shatteringFist)).toBeLessThan(0);
        });

        it('is worth playing when the wounds outweigh the alteration', function () {
            this.start({ opposing: ['hammer-knight'] });
            this.attach('ice-buff', this.emberHeart);
            // the 3 wounds, less the life lost, the card and the die
            expect(this.scoreOf(this.shatteringFist)).toBeCloseTo(3 - 1 - 0.25 - 0.4, 5);
        });

        it('is not worth playing when the alteration outweighs the wounds', function () {
            // Ice Golem loses 3 life: Ice Buff's 1 and its own 2 for having an alteration
            this.start({ opposing: ['mist-spirit'], mine: ['ice-golem'] });
            this.attach('ice-buff', this.iceGolem);
            expect(this.iceGolem.life).toBe(5);
            expect(this.scoreOf(this.shatteringFist)).toBeCloseTo(2 - 3 - 0.25 - 0.4, 5);
            // working it out leaves the unit as it was
            expect(this.iceGolem.upgrades.length).toBe(1);
            expect(this.iceGolem.life).toBe(5);
        });

        it('counts a damaged unit the alteration keeps alive as lost', function () {
            this.start({ opposing: ['hammer-knight'] });
            this.attach('ice-buff', this.emberHeart);
            this.emberHeart.tokens.damage = 4;
            // Ember Heart (3 attack, 1 life left) for 3 wounds
            expect(this.scoreOf(this.shatteringFist)).toBeLessThan(0);
        });

        it('is kept in hand on the bot turn, where it was played before', function () {
            this.start({ opposing: ['stormwind-sniper'] });
            const iceBuff = this.attach('ice-buff', this.emberHeart);
            // as in the game: Rin's ability is used, so the side action is free for the spell
            this.rinNorthfell.exhaust();
            this.player1.endTurn();
            expect(this.shatteringFist.location).toBe('hand');
            expect(this.emberHeart.upgrades).toContain(iceBuff);
        });

        it('was played on the bot turn with payoffIgnored', function () {
            const bot = { botProfile: 'payoffIgnored' };
            this.start({ opposing: ['stormwind-sniper'], bot });
            this.attach('ice-buff', this.emberHeart);
            // as in the game: Rin's ability is used, so the side action is free for the spell
            this.rinNorthfell.exhaust();
            this.player1.endTurn();
            expect(this.shatteringFist.location).toBe('discard');
            expect(this.emberHeart.upgrades.length).toBe(0);
        });
    });

    describe('Shattering Fist with a harmful alteration', function () {
        beforeEach(function () {
            this.start({ opposing: ['stormwind-sniper'], player1: { hand: ['regress'] } });
            this.regress = this.attach('regress', this.emberHeart);
        });

        it('is worth playing with no target for the wounds', function () {
            expect(this.emberHeart.attack).toBe(0);
            // no unit that could attack while Ember Heart, freed to attack, is exhausted
            this.stormwindSniper.exhaust();
            expect(this.scoreOf(this.shatteringFist)).toBeGreaterThan(0);
        });

        it('gains nothing from Regress when the unit cannot attack this round', function () {
            this.emberHeart.exhaust();
            expect(this.scoreOf(this.shatteringFist)).toBeLessThan(0);
        });

        it('chooses it over a helpful one', function () {
            const iceBuff = this.attach('ice-buff', this.emberHeart);
            const ranked = new BotChoicePolicy(this.bot).rankTargets(
                [this.game.actions.discard()],
                [iceBuff, this.regress]
            );
            expect(ranked[0].card).toBe(this.regress);
            expect(ranked[0].score).toBeGreaterThan(0);
            expect(ranked[1].score).toBeLessThan(0);
        });
    });

    it("leaves a harmful alteration on the opponent's unit", function () {
        this.start({ opposing: ['hammer-knight'], player1: { hand: ['regress'] } });
        const regress = this.attach('regress', this.hammerKnight);
        const iceBuff = this.attach('ice-buff', this.hammerKnight);
        const ranked = new BotChoicePolicy(this.bot).rankTargets(
            [this.game.actions.discard()],
            [regress, iceBuff]
        );
        expect(ranked.map((r) => r.card)).toEqual([iceBuff, regress]);
        expect(ranked[1].score).toBeLessThan(0);
    });

    describe('other cards with a cost first', function () {
        it('does not destroy a unit to heal an unhurt phoenixborn (Reclaim Soul)', function () {
            this.start({
                mine: ['mist-spirit'],
                bot: { hand: ['reclaim-soul'], dicepool: ['ceremonial'] }
            });
            expect(this.scoreOf(this.reclaimSoul)).toBeLessThan(0);
        });

        it('counts the ready spell Erase removes', function () {
            this.start({
                bot: {
                    phoenixborn: 'ethias-hollowbrook',
                    spellboard: ['summon-black-coil'],
                    hand: []
                }
            });
            const erase = this.scoreOf(this.ethiasHollowbrook);
            expect(erase).toBeLessThan(this.scoreOf(this.ethiasHollowbrook, 'payoffIgnored'));
        });
    });
});
