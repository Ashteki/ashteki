const Sentry = require('@sentry/node');

const GameServer = require('../../../server/gamenode/gameserver');
const errorSummary = require('../../../server/gamenode/errorSummary');
const logger = require('../../../server/log');

describe('The state sent with a game error', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['mist-spirit'],
                spellboard: ['summon-butterfly-monk'],
                dicepool: ['natural', 'charm'],
                hand: ['molten-gold']
            },
            player2: { phoenixborn: 'coal-roarkwin', inPlay: ['hammer-knight'] }
        });
        this.hammerKnight.tokens.damage = 2;
    });

    it('says what each player has', function () {
        const summary = errorSummary(this.game);

        expect(summary.game.id).toBe(this.game.id);
        expect(summary.game.steps).toContain('PlayerTurnsPhase');
        expect(summary['player player1']).toEqual(
            jasmine.objectContaining({
                phoenixborn: 'Aradel Summergaard',
                hand: 'Molten Gold',
                inPlay: 'Mist Spirit',
                spellboard: 'Summon Butterfly Monk',
                dice: 'natural power, charm power'
            })
        );
        expect(summary['player player1'].prompt).toContain('Choose');
        expect(summary['player player2'].inPlay).toBe('Hammer Knight (damage 2)');
    });

    it('has nothing so deep that Sentry cuts it off', function () {
        for (const value of Object.values(errorSummary(this.game))) {
            for (const inner of typeof value === 'object' ? Object.values(value) : [value]) {
                expect(typeof inner).not.toBe('object');
            }
        }
    });

    it('keeps the end of a long log', function () {
        for (let i = 1; i <= 300; i++) {
            this.game.addMessage(`line ${i}.`);
        }
        const { log } = errorSummary(this.game);

        expect(log).toContain('line 300.');
        expect(log).not.toContain('line 1.');
    });

    it('goes to Sentry with the error, also when that is a stack overflow', function () {
        spyOn(logger, 'error');
        const capture = spyOn(Sentry, 'captureException');
        const server = Object.create(GameServer.prototype);

        for (const error of [new Error('broken'), new RangeError('Maximum call stack size')]) {
            server.handleError(this.game, error);
            expect(capture).toHaveBeenCalledWith(error, {
                extra: jasmine.objectContaining({
                    'player player1': jasmine.objectContaining({ hand: 'Molten Gold' })
                })
            });
        }
        expect(capture.calls.mostRecent().args[1].extra.badSerialization).toBeDefined();
    });
});
