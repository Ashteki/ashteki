const BotGameRunner = require('../../../server/game/solo/BotGameRunner');
const ReplayPosition = require('../../../server/game/solo/ReplayPosition');
const {
    turnStarts,
    stepOfLogEntry,
    playerStep,
    botView,
    compare
} = require('../../../server/game/solo/ReplayAgreement');
const { Pseudonyms, fromJson } = require('../../../server/game/solo/ReplayFile');
const { loadCards } = require('../../../server/services/CardDataLoader');
const { loadPrecons } = require('../../../server/services/PreconDataLoader');

const card = (id, type, more = {}) => ({ id, name: id, type, ...more });
const player = (name) => ({ id: name, name, type: 'player' });

describe('ReplayAgreement', function () {
    describe('reading a card log entry', function () {
        it('describes the steps a player chooses', function () {
            const step = (entry) => stepOfLogEntry(entry, 'alice');
            expect(step({ type: 'med', obj: player('alice') })).toEqual({
                kind: 'meditate',
                card: null
            });
            expect(step({ type: 'pass', obj: player('alice') })).toEqual({
                kind: 'pass',
                card: null
            });
            expect(
                step({ type: 'attack', p: 'alice', obj: card('aradel-summergaard', 'Phoenixborn') })
            ).toEqual({ kind: 'attack-pb', card: null });
            expect(step({ type: 'attack', p: 'alice', obj: card('iron-worker', 'Ally') })).toEqual({
                kind: 'attack-unit',
                card: 'iron-worker'
            });
            expect(
                step({ type: 'use', p: 'alice', obj: card('', 'die', { magic: 'natural' }) })
            ).toEqual({ kind: 'die-power', card: 'natural' });
            expect(
                step({ type: 'use', p: 'alice', obj: card('summon-gilder', 'Ready Spell') })
            ).toEqual({ kind: 'use:spell', card: 'summon-gilder' });
            expect(step({ type: 'play', p: 'alice', obj: card('iron-worker', 'Ally') })).toEqual({
                kind: 'play:Ally',
                card: 'iron-worker'
            });
        });

        it("leaves out the other player's entries and conjurations coming into play", function () {
            expect(stepOfLogEntry({ type: 'med', obj: player('bob') }, 'alice')).toBeNull();
            expect(
                stepOfLogEntry(
                    { type: 'play', p: 'alice', obj: card('gilder', 'Conjuration') },
                    'alice'
                )
            ).toBeNull();
            expect(
                stepOfLogEntry({ type: 'des', obj: card('iron-worker', 'Ally') }, 'alice')
            ).toBeNull();
        });
    });

    describe("finding the player's first step in a turn", function () {
        const snapshot = (tag, round, cardLog, active = 'alice') => ({
            tag,
            state: {
                started: true,
                round,
                cardLog,
                players: {
                    alice: { name: 'alice', activePlayer: active === 'alice' },
                    bob: { name: 'bob', activePlayer: active === 'bob' }
                }
            }
        });
        const earlier = { type: 'play', p: 'bob', obj: card('iron-worker', 'Ally') };

        it('reads the entries made after the turn starts', function () {
            const log = [
                earlier,
                { type: 'play', p: 'alice', obj: card('gilder', 'Conjuration') },
                { type: 'med', obj: player('alice') },
                { type: 'play', p: 'alice', obj: card('hammer-knight', 'Ally') }
            ];
            const replay = {
                snapshots: [
                    snapshot('begin-turn', 1, [earlier]),
                    snapshot('ability', 1, log.slice(0, 3)),
                    snapshot('begin-turn', 1, log, 'bob')
                ]
            };

            expect(turnStarts(replay)).toEqual([
                { index: 0, round: 1, player: 'alice' },
                { index: 2, round: 1, player: 'bob' }
            ]);
            expect(playerStep(replay, 0, 'alice')).toEqual({ kind: 'meditate', card: null });
        });

        it('gives nothing when the round ended with the turn', function () {
            const replay = {
                snapshots: [snapshot('begin-turn', 1, [earlier]), snapshot('prepare', 2, [])]
            };

            expect(playerStep(replay, 0, 'alice')).toBeNull();
        });
    });

    describe('comparing', function () {
        it('counts the kind, the card and where the bot ranks the player’s step', function () {
            const view = {
                step: { kind: 'play:Ally', card: 'iron-worker' },
                ranked: [
                    { kind: 'play:Ally', card: 'iron-worker' },
                    { kind: 'play:Ally', card: 'hammer-knight' }
                ]
            };

            expect(compare(view, { kind: 'play:Ally', card: 'hammer-knight' })).toEqual({
                kind: true,
                exact: false,
                rank: 2
            });
            expect(compare(view, { kind: 'meditate', card: null })).toEqual({
                kind: false,
                exact: false,
                rank: null
            });
        });
    });
});

describe('ReplayPosition', function () {
    beforeAll(function () {
        const cards = loadCards();
        const aparty = loadPrecons().filter((d) => d.groupName === 'aparty');
        const runner = new BotGameRunner({ cards });
        const snapshots = [];
        runner.playGame(aparty[0], aparty[1], 'replay-position-test', {
            firstPlayer: 'bot1',
            onSnapshot: (s) => snapshots.push(s)
        });
        this.replay = fromJson({ replay: snapshots }, new Pseudonyms());
        this.builder = new ReplayPosition({ cards });
    });

    const ids = (cards) => cards.map((c) => c.id).sort();
    const dice = (list) => list.map((d) => `${d.magic} ${d.level} ${!!d.exhausted}`).sort();

    it('rebuilds a later turn start as the snapshot has it', function () {
        // the first turn start of round 2 or later with units on both sides
        const position = turnStarts(this.replay).find((p) => {
            const players = Object.values(this.replay.snapshots[p.index].state.players);
            return (
                p.round >= 2 &&
                players.every((pl) =>
                    pl.cardPiles.cardsInPlay.some((c) => c.type !== 'Phoenixborn')
                )
            );
        });
        expect(position).toBeDefined();
        const state = this.replay.snapshots[position.index].state;

        const built = this.builder.build(this.replay, this.replay.snapshots[position.index]);

        expect(built.mismatches).toEqual([]);
        expect(built.player.name).toBe(position.player);
        expect(built.game.activePlayer).toBe(built.player);
        expect(built.game.round).toBe(state.round);
        for (const [name, snap] of Object.entries(state.players)) {
            const engine = built.game.getPlayerByName(name);
            expect(ids(engine.hand)).toEqual(ids(snap.cardPiles.hand));
            expect(engine.deck.map((c) => c.id)).toEqual(snap.cardPiles.deck.map((c) => c.id));
            expect(ids(engine.discard)).toEqual(ids(snap.cardPiles.discard));
            expect(ids(engine.spellboard)).toEqual(ids(snap.cardPiles.spells));
            expect(ids(engine.unitsInPlay)).toEqual(
                ids(snap.cardPiles.cardsInPlay.filter((c) => c.type !== 'Phoenixborn'))
            );
            for (const unit of engine.unitsInPlay) {
                const entry = snap.cardPiles.cardsInPlay.find(
                    (c) => c.id === unit.id && (c.tokens.damage || 0) === unit.damage
                );
                expect(entry).toBeDefined();
            }

            expect(dice(engine.dice)).toEqual(dice(snap.dice));
            expect(engine.phoenixborn.damage).toBe(snap.phoenixborn.tokens.damage || 0);
        }
    });

    it('asks the bot for its step without taking it', function () {
        const position = turnStarts(this.replay)[3];
        const built = this.builder.build(this.replay, this.replay.snapshots[position.index]);
        const hand = built.player.hand.length;

        const view = botView(built);

        expect(view.step.kind).toEqual(jasmine.any(String));
        expect(view.ranked.every((r) => r.weight > 0)).toBe(true);
        expect(built.player.hand.length).toBe(hand);
        expect(built.player.actions.main).toBe(true);
    });
});
