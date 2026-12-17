const BotGameRunner = require('../../../server/game/solo/BotGameRunner');
const { loadCards } = require('../../../server/services/CardDataLoader');
const { loadPrecons } = require('../../../server/services/PreconDataLoader');
const { Pseudonyms, fromJson, decks, winner } = require('../../../server/game/solo/ReplayFile');
const { gamePace, averagePace } = require('../../../server/game/solo/GamePace');

// a replay state with two players, alice going first
function state(round, extra = {}) {
    const player = (name, id, firstPlayer, more = {}) => ({
        name,
        id,
        firstPlayer,
        totalDiceSpend: 0,
        phoenixborn: { id: 'aradel-summergaard', name: 'Aradel Summergaard', tokens: {} },
        dice: [{ magic: 'natural' }, { magic: 'natural' }, { magic: 'charm' }],
        firstFive: [{ id: 'iron-worker' }],
        cardPiles: {
            deck: [{ id: 'iron-worker' }, { id: 'molten-gold' }],
            hand: [{ id: 'iron-worker' }],
            spells: [],
            archives: [{ id: 'frostback-bear' }],
            cardsInPlay: []
        },
        ...more
    });
    return {
        started: true,
        round,
        name: 'Test game',
        cardLog: [],
        messages: [],
        players: {
            alice: player('alice', 'a1', true, extra.alice),
            bob: player('bob', 'b1', false, extra.bob)
        },
        ...extra.state
    };
}

describe('ReplayFile', function () {
    beforeEach(function () {
        this.replay = fromJson(
            {
                replay: [
                    { gameId: 'g1', tag: 'prepare', state: state(1) },
                    {
                        gameId: 'g1',
                        tag: 'end',
                        state: state(2, {
                            state: {
                                messages: [
                                    {
                                        message: {
                                            alert: {
                                                message: [
                                                    { name: 'bob', argType: 'nonAvatarPlayer' },
                                                    ' has won the game'
                                                ]
                                            }
                                        }
                                    }
                                ]
                            }
                        })
                    }
                ]
            },
            (this.pseudonyms = new Pseudonyms())
        );
    });

    it('replaces player names with pseudonyms everywhere', function () {
        expect(this.replay.first).toBe('P01');
        expect(this.replay.second).toBe('P02');
        const text = JSON.stringify(this.replay.snapshots);
        expect(text).not.toContain('alice');
        expect(text).not.toContain('bob');
        expect(Object.keys(this.replay.snapshots[0].state.players)).toEqual(['P01', 'P02']);
    });

    it('replaces spectator names, names in chat and the game name, and drops account details', function () {
        const replay = fromJson(
            {
                replay: [
                    {
                        gameId: 'g2',
                        tag: 'end',
                        state: state(1, {
                            alice: { avatar: 'alice-1234', user: { avatar: 'alice-1234' } },
                            state: {
                                name: "alice's game",
                                spectators: [{ id: 's1', name: 'carol' }],
                                messages: [
                                    {
                                        message: {
                                            alert: {
                                                message: [
                                                    'dave',
                                                    ' has joined the game as a spectator'
                                                ]
                                            }
                                        }
                                    },
                                    {
                                        message: [
                                            { name: 'bob' },
                                            ' ',
                                            'gg Alice, well played dave'
                                        ]
                                    }
                                ]
                            }
                        })
                    }
                ]
            },
            new Pseudonyms()
        );
        const text = JSON.stringify(replay.snapshots).toLowerCase();
        ['alice', 'bob', 'carol', 'dave'].forEach((name) => expect(text).not.toContain(name));
        expect(replay.snapshots[0].state.messages[1].message[2]).toBe('gg P01, well played P04');
        expect(replay.snapshots[0].state.players.P01.user).toBeUndefined();
    });

    it('keeps a player pseudonym in later replays', function () {
        const next = fromJson(
            { replay: [{ gameId: 'g2', tag: 'end', state: state(1) }] },
            this.pseudonyms
        );
        expect(next.first).toBe('P01');
        expect(next.second).toBe('P02');
    });

    it('finds the winner from the chat', function () {
        expect(winner(this.replay)).toBe('P02');
    });

    it('reads each deck as a precon deck holds it, marking the first five', function () {
        const deck = decks(this.replay).P01;
        expect(deck.phoenixborn).toEqual([{ id: 'aradel-summergaard', count: 1 }]);
        expect(deck.cards).toEqual([
            { id: 'iron-worker', count: 2, ff: true },
            { id: 'molten-gold', count: 1 }
        ]);
        expect(deck.conjurations).toEqual([{ id: 'frostback-bear', count: 1 }]);
        expect(deck.dicepool).toEqual([
            { magic: 'natural', count: 2 },
            { magic: 'charm', count: 1 }
        ]);
        expect(deck.name).not.toContain('alice');
    });
});

describe('GamePace', function () {
    it('counts each player round by round', function () {
        const play = (p, type) => ({ type: 'play', p, obj: { type } });
        const snapshots = [
            { tag: 'prepare', state: state(1) },
            {
                tag: 'attackers-declared',
                state: state(1, {
                    state: {
                        attack: { attackingPlayer: 'a1', isPBAttack: true, battles: [{}, {}] }
                    }
                })
            },
            {
                tag: 'begin-turn',
                state: state(1, {
                    alice: { totalDiceSpend: 4 },
                    state: {
                        cardLog: [
                            play('alice', 'Ready Spell'),
                            play('alice', 'Ally'),
                            play('bob', 'Ally'),
                            { type: 'use', p: 'alice', obj: { type: 'Ready Spell' } },
                            { type: 'use', p: 'bob', obj: { type: 'die', magic: 'natural' } },
                            { type: 'med', obj: { type: 'player', name: 'bob' } }
                        ]
                    }
                })
            },
            {
                tag: 'begin-turn',
                state: state(2, {
                    alice: { totalDiceSpend: 7 },
                    state: { cardLog: [play('alice', 'Action Spell')] }
                })
            }
        ];

        const pace = gamePace(snapshots);
        expect(pace.rounds).toBe(2);
        const [alice1, alice2] = pace.players.alice;
        expect(alice1).toEqual(
            jasmine.objectContaining({
                diceSpent: 4,
                played: { 'Ready Spell': 1, Ally: 1 },
                spellUses: 1,
                diePowers: 0,
                meditations: 0,
                attacks: 1,
                pbAttacks: 1,
                attackers: 2
            })
        );
        expect(alice2.diceSpent).toBe(3);
        expect(alice2.played).toEqual({ 'Action Spell': 1 });
        expect(pace.players.bob[0]).toEqual(
            jasmine.objectContaining({ diePowers: 1, meditations: 1, attacks: 0 })
        );

        const average = averagePace([pace]);
        expect(average[0].samples).toBe(2);
        expect(average[0].diceSpent).toBe(2);
        expect(average[0].played.Ally).toBe(1);
    });
});

describe('BotGameRunner snapshots', function () {
    it('gives the same snapshots a replay holds, for pace figures', function () {
        const aparty = loadPrecons().filter((d) => d.groupName === 'aparty');
        const runner = new BotGameRunner({ cards: loadCards() });
        const snapshots = [];
        const result = runner.playGame(aparty[0], aparty[1], 'snapshot-test', {
            firstPlayer: 'bot1',
            onSnapshot: (s) => snapshots.push(s)
        });

        expect(result.errors).toEqual([]);
        const tags = snapshots.map((s) => s.tag);
        expect(tags).toContain('prepare');
        expect(tags).toContain('begin-turn');
        expect(tags).toContain('attackers-declared');
        const pace = gamePace(snapshots);
        expect(pace.rounds).toBe(result.rounds);
        expect(pace.players.bot1[0].diceSpent).toBeGreaterThan(0);
        // each snapshot is the state when it was taken, not as the game ends
        expect(snapshots[0].state.players.bot1.phoenixborn.tokens.damage || 0).toBe(0);
    });
});
