const GameServer = require('../../../server/gamenode/gameserver');
const GameStateWriter = require('../../../server/gamenode/GameStateWriter');
const ReplayService = require('../../../server/services/AshesReplayService');
const { packReplay, unpackReplay, expandReplay } = require('../../../server/replayFormat');
const { fromJson } = require('../../../server/game/solo/ReplayFile');

const copy = (value) => JSON.parse(JSON.stringify(value));

describe('Replays', function () {
    beforeAll(async function () {
        const { replaySteps, replayStateAt } = await import('../../../client/replaySteps.mjs');
        this.replaySteps = replaySteps;
        // every step with its state, as the client shows them
        this.clientStates = (replay) => {
            const steps = replaySteps(replay);
            return steps.map(({ tag }, i) => ({ tag, state: replayStateAt(steps, i) }));
        };
    });

    describe('kept by the game node', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['blue-jaguar'],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    hand: ['molten-gold']
                },
                player2: {
                    phoenixborn: 'coal-roarkwin',
                    inPlay: ['flute-mage'],
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                }
            });

            // skip the constructor (servers, Redis)
            this.server = Object.create(GameServer.prototype);
            this.server.replayRecorders = new WeakMap();
            this.server.games = { [this.game.id]: this.game };
            this.sent = [];
            this.server.gameSocket = { send: (command, arg) => this.sent.push({ command, arg }) };

            // the full states the replay should give back
            this.states = [];
            this.step = (tag) => {
                this.states.push({
                    tag,
                    state: copy(new GameStateWriter(this.game).getStateForReplay())
                });
                this.server.saveReplayState(this.game, tag);
            };
            this.lastReplay = () =>
                unpackReplay(Buffer.from(this.sent[this.sent.length - 1].arg.data, 'base64'));
        });

        it('gives back every state, on the server and in the client', function () {
            this.step('prepare');
            this.player1.play(this.moltenGold);
            this.player1.clickCard(this.fluteMage);
            this.step('ability');
            this.step('ability'); // nothing changed
            this.player1.endTurn();
            this.step('begin-turn');
            this.step('end');

            const replay = this.lastReplay();
            expect(replay.steps[1].delta).toBeDefined();
            expect(replay.steps[2]).toEqual({ tag: 'ability' });
            expect(this.states[1].state).not.toEqual(this.states[0].state);

            const expanded = expandReplay(copy(replay));
            expect(expanded.map(({ tag, state }) => ({ tag, state }))).toEqual(this.states);
            expect(expanded[0].gameId).toBe(this.game.id);
            const saved = copy(replay);
            expect(this.clientStates(replay)).toEqual(this.states);
            expect(replay).toEqual(saved); // so steps can be shown again, in any order
        });

        describe('for state updates', function () {
            beforeEach(function () {
                this.game.saveReplay = true;
                this.tags = () => {
                    this.server.sendReplay(this.game);
                    return this.lastReplay().steps.map((s) => s.tag);
                };
            });

            it('have a step each time the players are sent a change', function () {
                this.server.sendGameState(this.game);
                this.player1.play(this.moltenGold);
                this.server.sendGameState(this.game);
                this.server.sendGameState(this.game); // nothing changed
                this.player1.clickCard(this.fluteMage);
                this.server.sendGameState(this.game);
                expect(this.tags()).toEqual(['update', 'update', 'update']);

                const states = this.clientStates(this.lastReplay());
                expect(states[2].state).toEqual(
                    copy(new GameStateWriter(this.game).getStateForReplay())
                );
            });

            it('have none for clocks, chat, connections, settings or actions left alone', function () {
                const player = this.player1.player;
                player.socket = undefined;
                this.game.allowSpectators = true;
                let timeLeft = 100;
                player.clock = { getState: () => ({ timeLeft }) };
                this.server.sendGameState(this.game);

                const asides = [
                    () => (timeLeft = 90),
                    () => this.game.addMessage('hello'),
                    () => this.game.watch('socket1', { username: 'watcher', permissions: {} }),
                    () => (player.id = 'socket2'),
                    () => (player.socket = { send: () => {} }),
                    () => (player.disconnectedAt = new Date()),
                    () => (player.optionSettings = { ...player.optionSettings, added: true }),
                    () => (player.actions = { ...player.actions, side: 0 })
                ];
                const state = () => copy(new GameStateWriter(this.game).getStateForReplay());
                for (const change of asides) {
                    const before = state();
                    change();
                    expect(state()).not.toEqual(before);
                    this.server.sendGameState(this.game);
                }

                expect(this.tags()).toEqual(['update']);

                // the next change in the game brings them
                this.player1.dicepool[0].exhaust();
                this.server.sendGameState(this.game);
                expect(this.tags()).toEqual(['update', 'update']);
                expect(this.clientStates(this.lastReplay())[1].state).toEqual(state());
            });

            it("have none for a computer opponent's prompt alone", function () {
                this.game.solo = true;
                spyOnProperty(this.player2.player, 'isDummy').and.returnValue(true);
                this.server.sendGameState(this.game);
                const { promptState } = this.player2.player;
                promptState.menuTitle = 'Choose a card to play or use';
                promptState.buttons = [{ text: 'Attack', arg: 'attack' }];
                expect(
                    new GameStateWriter(this.game).getStateForReplay().players.player2.menuTitle
                ).toBe('Choose a card to play or use');
                this.server.sendGameState(this.game);
                expect(this.tags()).toEqual(['update']);

                // a step the engine saves has it
                this.step('ability');
                expect(this.tags()).toEqual(['update', 'ability']);
                const { state } = this.clientStates(this.lastReplay())[1];
                expect(state.players.player2.menuTitle).toBe('Choose a card to play or use');
            });

            it('are not kept for a game that saves no replay', function () {
                this.game.saveReplay = false;
                this.server.sendGameState(this.game);
                this.server.sendReplay(this.game);
                expect(this.sent).toEqual([]);
            });

            it("leave out the players' deck notes, shown in setup", function () {
                this.game.currentPhase = 'setup';
                this.player1.player.deckNotes = 'my plan';
                const { players } = new GameStateWriter(this.game).getStateForReplay();
                expect(players.player1.deckNotes).toBe('');
            });
        });

        it('go to the lobby each round and turn and at the end, whole', function () {
            this.step('prepare');
            this.step('ability');
            expect(this.sent.map((s) => s.command)).toEqual(['REPLAY']);

            this.step('begin-turn');
            this.step('end');
            expect(this.sent.map((s) => s.arg.steps)).toEqual([1, 3, 4]);
            expect(this.sent[2].arg.gameId).toBe(this.game.id);
        });

        it('go to the lobby when a game closes, if it has not had every step', function () {
            this.step('prepare');
            this.step('ability');
            this.server.removeGame(this.game);
            expect(this.sent.map((s) => s.arg.steps)).toEqual([1, 2]);
            expect(this.server.games).toEqual({});

            this.server.removeGame(this.game);
            expect(this.sent.length).toBe(2);
        });

        it('do not break the game when a step cannot be added', function () {
            spyOn(GameStateWriter.prototype, 'getStateForReplay').and.throwError('broken');
            expect(() => this.server.saveReplayState(this.game, 'prepare')).not.toThrow();
            expect(this.sent).toEqual([]);
        });
    });

    describe('in the database', function () {
        beforeEach(function () {
            this.docs = [];
            this.collection = {
                createIndex: jasmine.createSpy('createIndex').and.resolveTo(),
                updateOne: jasmine.createSpy('updateOne').and.resolveTo(),
                find: () => ({ toArray: async () => this.docs })
            };
            this.service = new ReplayService(null, { collection: () => this.collection });
        });

        it('are one document a game, found by an index', async function () {
            const data = packReplay('g1', ['{"tag":"prepare","state":{}}']);
            await this.service.save({ gameId: 'g1', steps: 1, data: data.toString('base64') });

            const [filter, update, options] = this.collection.updateOne.calls.mostRecent().args;
            expect(filter).toEqual({ gameId: 'g1', format: 'deltas' });
            expect(update.$set.data).toEqual(data);
            expect(update.$set.timeStamp).toEqual(jasmine.any(Date));
            expect(options).toEqual({ upsert: true });
            expect(this.collection.createIndex).toHaveBeenCalledOnceWith({ gameId: 1 });
        });

        it('are saved one at a time for a game, going on after a failure', async function () {
            const writes = [];
            this.collection.updateOne.and.callFake(
                (filter, update) =>
                    new Promise((resolve, reject) =>
                        writes.push({ steps: update.$set.steps, resolve, reject })
                    )
            );
            const settle = () => new Promise((resolve) => setImmediate(resolve));
            const first = this.service.save({ gameId: 'g1', steps: 1, data: '' });
            const second = this.service.save({ gameId: 'g1', steps: 2, data: '' });
            const other = this.service.save({ gameId: 'g2', steps: 9, data: '' });
            await settle();
            expect(writes.map((w) => w.steps)).toEqual([1, 9]);

            writes[0].reject(new Error('no database'));
            await expectAsync(first).toBeRejected();
            await settle();
            expect(writes.map((w) => w.steps)).toEqual([1, 9, 2]);

            writes[1].resolve();
            writes[2].resolve();
            await Promise.all([second, other]);
            await settle();
            expect(this.service.saving.size).toBe(0);
        });

        it('are unpacked when read', async function () {
            this.docs = [
                { format: 'deltas', data: packReplay('g1', ['{"tag":"end","state":{"round":1}}']) }
            ];
            expect(await this.service.getReplayForGame('g1')).toEqual({
                format: 'deltas',
                gameId: 'g1',
                steps: [{ tag: 'end', state: { round: 1 } }]
            });
        });

        it('from before the deltas are read as they are', async function () {
            this.docs = [{ gameId: 'g1', tag: 'prepare', state: { round: 1 } }];
            const replay = await this.service.getReplayForGame('g1');
            expect(replay).toEqual(this.docs);
            expect(this.replaySteps(replay)).toBe(replay);
            expect(expandReplay(replay)).toBe(replay);
        });
    });

    it('are read from files in the delta format', function () {
        const player = (id, firstPlayer) => ({ name: id, id, firstPlayer });
        const players = { alice: player('alice', true), bob: player('bob', false) };
        const replay = fromJson({
            success: true,
            replay: {
                format: 'deltas',
                gameId: 'g1',
                steps: [
                    { tag: 'update', state: { round: 0, messages: [], players } },
                    { tag: 'prepare', delta: { round: [1] } },
                    { tag: 'update', delta: { round: [7] } },
                    { tag: 'end', delta: { round: [2] } }
                ]
            }
        });
        expect(replay.gameId).toBe('g1');
        expect(replay.first).toBe('P01');
        expect(replay.snapshots.map((s) => [s.tag, s.state.round])).toEqual([
            ['prepare', 1],
            ['end', 2]
        ]);
    });
});
