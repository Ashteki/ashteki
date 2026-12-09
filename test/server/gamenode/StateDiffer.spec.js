const GameStateWriter = require('../../../server/gamenode/GameStateWriter');
const StateDiffer = require('../../../server/gamenode/StateDiffer');

// What reaches the client: socket.io sends JSON.
const overTheWire = (value) => JSON.parse(JSON.stringify(value));

/**
 * Plays the client's part for one viewer: keeps the state built from full states and deltas,
 * and checks it against the full state the server would otherwise have sent.
 */
class ClientTracker {
    constructor(game, userName) {
        this.game = game;
        this.userName = userName;
        this.differ = new StateDiffer();
        this.state = undefined;
        this.seq = undefined;
        this.patches = 0;
    }

    update() {
        const fullState = new GameStateWriter(this.game).getState(this.userName);
        const update = this.differ.next(this.game.id, fullState);

        if (update) {
            if (update.full) {
                this.state = overTheWire(update.full);
            } else {
                expect(update.seq).toBe(this.seq + 1);
                this.state = StateDiffer.patch(this.state, overTheWire(update.delta));
                this.patches++;
            }

            this.seq = update.seq;
        }

        expect(this.state).toEqual(overTheWire(fullState));
    }
}

describe('StateDiffer', function () {
    describe('next', function () {
        beforeEach(function () {
            this.differ = new StateDiffer();
        });

        it('returns the full state first', function () {
            const update = this.differ.next('game1', { a: 1 });

            expect(update.full).toEqual({ a: 1 });
            expect(update.delta).toBeUndefined();
            expect(update.seq).toBe(1);
        });

        it('returns a delta once a state has been sent', function () {
            this.differ.next('game1', { a: 1, b: 2 });
            const update = this.differ.next('game1', { a: 1, b: 3 });

            expect(update.full).toBeUndefined();
            expect(update.delta).toBeDefined();
            expect(update.seq).toBe(2);
        });

        it('returns null when nothing changed', function () {
            this.differ.next('game1', { a: 1 });

            expect(this.differ.next('game1', { a: 1 })).toBeNull();
        });

        it('returns the full state for a different game', function () {
            this.differ.next('game1', { a: 1 });
            const update = this.differ.next('game2', { a: 2 });

            expect(update.full).toEqual({ a: 2 });
        });

        it('returns the full state after a reset', function () {
            this.differ.next('game1', { a: 1 });
            this.differ.reset();
            const update = this.differ.next('game1', { a: 1 });

            expect(update.full).toEqual({ a: 1 });
            expect(update.seq).toBe(1);
        });

        it('notices changes to live objects held in the state', function () {
            const messages = ['one'];
            this.differ.next('game1', { messages });
            messages.push('two');
            const update = this.differ.next('game1', { messages });

            expect(update).not.toBeNull();
            expect(StateDiffer.patch({ messages: ['one'] }, overTheWire(update.delta))).toEqual({
                messages: ['one', 'two']
            });
        });

        it('leaves out values that are replaced or removed', function () {
            this.differ.next('game1', { a: 'a long old value', list: [{ uuid: 'x', v: 'old' }] });
            const update = this.differ.next('game1', { a: 'new', list: [] });

            expect(JSON.stringify(update.delta)).not.toContain('old');
        });
    });

    describe('during a game', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['blue-jaguar', 'mist-spirit', 'iron-worker'],
                    spellboard: ['summon-butterfly-monk'],
                    dicepool: ['natural', 'natural', 'illusion', 'charm'],
                    hand: ['molten-gold']
                },
                player2: {
                    phoenixborn: 'coal-roarkwin',
                    inPlay: ['flute-mage', 'gilder', 'sleeping-widow'],
                    spellboard: [],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    hand: ['anchornaut']
                }
            });

            this.trackers = [
                new ClientTracker(this.game, 'player1'),
                new ClientTracker(this.game, 'player2'),
                new ClientTracker(this.game, null) // spectator
            ];
            this.check = () => this.trackers.forEach((tracker) => tracker.update());
            this.check();
        });

        it('rebuilds each state from deltas through an attack and a spell', function () {
            this.player1.clickPrompt('Attack');
            this.check();
            this.player1.clickCard(this.fluteMage); // target
            this.check();
            this.player1.clickCard(this.mistSpirit); // attacker
            this.check();
            this.player2.clickPrompt('Done'); // no guard
            this.check();
            this.player2.clickPrompt('No'); // no counter
            this.check();

            expect(this.fluteMage.tokens.damage).toBe(1);

            this.player1.endTurn();
            this.check();

            this.player2.play(this.anchornaut);
            this.check();
            this.player2.clickDie(0);
            this.check();
            this.player2.clickCard(this.blueJaguar); // Throw 1
            this.check();

            expect(this.anchornaut.location).toBe('play area');

            this.player2.endTurn();
            this.check();

            this.player1.dicepool[0].level = 'class';
            this.player1.dicepool[1].level = 'class';
            this.check();

            this.player1.play(this.moltenGold);
            this.check();
            this.player1.clickCard(this.gilder);
            this.check();
            this.player2.clickCard(this.anchornaut); // Gilder's Inheritance
            this.check();

            expect(this.gilder.location).toBe('archives');
            expect(this.moltenGold.location).toBe('discard');

            this.player1.endTurn();
            this.check();

            for (const tracker of this.trackers) {
                expect(tracker.patches).toBeGreaterThan(0);
            }
        });

        it('sends much less than the full state', function () {
            this.player1.clickPrompt('Attack');
            const fullState = new GameStateWriter(this.game).getState('player1');
            const update = this.trackers[0].differ.next(this.game.id, fullState);

            expect(JSON.stringify(update.delta).length).toBeLessThan(update.size / 4);
        });
    });
});
