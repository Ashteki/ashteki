const GameServer = require('../../../server/gamenode/gameserver');
const PendingGame = require('../../../server/pendinggame');
const User = require('../../../server/models/User');

describe('A game the lobby sends to its node', function () {
    beforeEach(function () {
        this.setupTest({
            player1: { phoenixborn: 'aradel-summergaard' },
            player2: { phoenixborn: 'coal-roarkwin' }
        });

        // skip the constructor (servers, Redis)
        const server = Object.create(GameServer.prototype);
        server.games = {};
        server.waitingSockets = new Map();

        // starts a game as the lobby and the node do, and gives its chat as text
        this.start = (rematch) => {
            const users = ['player1', 'player2'].map(
                (username) =>
                    new User({ _id: username, username, settings: { optionSettings: {} } })
            );
            const pending = new PendingGame(users[0], { gameFormat: 'constructed' });
            pending.rematch = rematch;
            for (const user of users) {
                pending.addPlayer(user.username, user);
                const { deckData } = this.game.getPlayerByName(user.username);
                pending.selectDeck(user.username, { ...deckData });
            }

            server.onStartGame(JSON.parse(JSON.stringify(pending.getStartGameDetails())));
            return JSON.stringify(server.games[pending.id].gameChat.messages);
        };
    });

    it('says so when it is a rematch', function () {
        expect(this.start(true)).toContain('The rematch is ready');
    });

    it('does not when it is not', function () {
        expect(this.start(false)).not.toContain('The rematch is ready');
    });
});
