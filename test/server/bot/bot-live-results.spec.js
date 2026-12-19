const { chooseProfile } = require('../../../server/game/solo/BotProfile');
const { botGameRow, summarise } = require('../../../server/game/solo/BotLiveResults');
const PendingGame = require('../../../server/pendinggame');
const DummyUser = require('../../../server/models/DummyUser');
const User = require('../../../server/models/User');

describe('Bot profiles in games against people', function () {
    describe('choosing a lobby bot profile', function () {
        it('chooses by weight', function () {
            const weights = { default: 3, pbFlat: 1 };
            expect(chooseProfile(weights, () => 0)).toBe('default');
            expect(chooseProfile(weights, () => 0.74)).toBe('default');
            expect(chooseProfile(weights, () => 0.76)).toBe('pbFlat');
            expect(chooseProfile(weights, () => 0.999)).toBe('pbFlat');
        });

        it('leaves out unknown profiles and weights that are not positive', function () {
            expect(chooseProfile({ noSuchProfile: 5, pbFlat: 0, default: 1 }, () => 0.5)).toBe(
                'default'
            );
        });

        it('plays default without usable weights', function () {
            expect(chooseProfile(undefined)).toBe('default');
            expect(chooseProfile({ noSuchProfile: 1 })).toBe('default');
        });
    });

    describe('a pending bot game', function () {
        beforeEach(function () {
            const owner = new User({ _id: 1, username: 'alice', settings: {} });
            this.game = new PendingGame(owner, { newGameType: 'bot', name: 'test' });
            this.game.addPlayer(1, owner);
            this.game.addPlayer(0, new DummyUser(DummyUser.BOT_USERNAME));
            this.game.players[DummyUser.BOT_USERNAME].botProfile = 'pbFlat';
            const deck = { phoenixborn: [{ card: { name: 'Aradel Summergaard' } }] };
            Object.values(this.game.players).forEach((p) => (p.deck = deck));
        });

        it('sends the bot profile to the game node', function () {
            const details = this.game.getStartGameDetails();
            expect(details.players[DummyUser.BOT_USERNAME].botProfile).toBe('pbFlat');
            expect(details.players.alice.botProfile).toBeUndefined();
        });

        it('records it, and the game type, when the game starts', function () {
            const saved = this.game.getSaveState();
            expect(saved.newGameType).toBe('bot');
            expect(saved.players.find((p) => p.name === DummyUser.BOT_USERNAME).botProfile).toBe(
                'pbFlat'
            );
            expect(saved.players.find((p) => p.name === 'alice').botProfile).toBeUndefined();
        });

        it('saves a replay, whoever created it', function () {
            expect(this.game.saveReplay).toBe(true);
            expect(this.game.getStartGameDetails().saveReplay).toBe(true);
        });

        it('leaves other games to their creator', function () {
            const owner = new User({ _id: 2, username: 'bob', settings: {} });
            expect(new PendingGame(owner, { newGameType: 'pvp' }).saveReplay).toBeFalsy();
            expect(
                new PendingGame(owner, { newGameType: 'pvp', saveReplay: true }).saveReplay
            ).toBe(true);
        });
    });

    describe("a bot game's save state", function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: [],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile: 'pbFlat',
                    phoenixborn: 'saria-guideman',
                    inPlay: [],
                    spellboard: [],
                    dicepool: ['illusion', 'illusion', 'illusion', 'illusion']
                }
            });
        });

        it("records the bot's profile and stalls, the first player and the version", function () {
            const saved = this.game.getSaveState();
            const bot = saved.players.find((p) => p.name === this.player2.player.name);
            const human = saved.players.find((p) => p.name === this.player1.player.name);
            expect(bot.botProfile).toBe('pbFlat');
            expect(bot.botStalls).toEqual([]);
            expect(human.botProfile).toBeUndefined();
            expect(saved.firstPlayer).toBe(this.game.gameFirstPlayer.name);
            expect(saved.version).toEqual(jasmine.any(String));
        });
    });

    describe('reading stored games', function () {
        const game = (winner, botProfile, more = {}) => ({
            gameId: `g-${Math.random()}`,
            winner,
            version: 'abc1234',
            round: 4,
            firstPlayer: 'Bound Soul',
            players: [
                { name: 'alice', deck: 'Aradel Summergaard', deckName: 'Frogs' },
                {
                    name: 'Bound Soul',
                    deck: 'Saria Guideman',
                    deckName: 'The Witch',
                    botProfile,
                    botStalls: []
                }
            ],
            ...more
        });

        it('makes a row of a bot game', function () {
            const row = botGameRow(game('Bound Soul', 'pbFlat'));
            expect(row).toEqual(
                jasmine.objectContaining({
                    profile: 'pbFlat',
                    human: 'alice',
                    botDeck: 'The Witch',
                    humanDeck: 'Frogs',
                    result: 'bot',
                    rounds: 4,
                    botFirst: true,
                    version: 'abc1234'
                })
            );
        });

        it('counts a game recorded before profiles were as default', function () {
            const row = botGameRow(game('alice', undefined));
            expect(row.profile).toBe('default (not recorded)');
            expect(row.result).toBe('human');
        });

        it('leaves out games without the bot', function () {
            expect(
                botGameRow({ players: [{ name: 'alice' }, { name: 'bob' }], winner: 'bob' })
            ).toBeNull();
        });

        it('summarises wins by profile, counting only finished games in the rate', function () {
            const rows = [
                game('Bound Soul', 'pbFlat'),
                game('alice', 'pbFlat'),
                game(undefined, 'pbFlat'),
                game('alice', 'default', {
                    players: [
                        { name: 'alice', deck: 'Aradel Summergaard' },
                        {
                            name: 'Bound Soul',
                            deck: 'Saria Guideman',
                            botProfile: 'default',
                            botStalls: ['CollectTokenPrompt']
                        }
                    ]
                })
            ].map(botGameRow);
            const summary = summarise(rows);
            expect(summary.overall).toEqual({ games: 4, finished: 3, botWins: 1, botWinRate: 33 });
            expect(summary.byProfile.pbFlat).toEqual({
                games: 3,
                finished: 2,
                botWins: 1,
                botWinRate: 50
            });
            expect(summary.byProfile.default.botWinRate).toBe(0);
            expect(summary.byProfileAndVersion['pbFlat @ abc1234'].games).toBe(3);
            expect(summary.byPlayer.alice.games).toBe(4);
            expect(summary.stalls).toEqual({ CollectTokenPrompt: 1 });
        });
    });
});
