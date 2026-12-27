const passport = require('passport');

const optionalLogin = require('./optionalLogin');
const { wrapAsync } = require('../util.js');
const ConfigService = require('../services/ConfigService');
const AshesCardService = require('../services/AshesCardService');
const AshesDeckService = require('../services/AshesDeckService');
const AshesGameService = require('../services/AshesGameService');
const DeckLikeService = require('../services/DeckLikeService');
const EventService = require('../services/EventService');
const PublishedDeckService = require('../services/PublishedDeckService');
const SharedDeckService = require('../services/SharedDeckService');
const { TournamentError, TournamentService } = require('../services/TournamentService');
const UserService = require('../services/AshesUserService');

function makeTournaments() {
    const configService = new ConfigService();
    const deckService = new AshesDeckService(configService);

    return new TournamentService({
        eventService: new EventService(configService),
        userService: new UserService(configService),
        deckService,
        cardService: new AshesCardService(configService),
        publishedDecks: new PublishedDeckService(
            new SharedDeckService(configService),
            deckService,
            new AshesGameService(configService),
            new DeckLikeService(configService)
        )
    });
}

// options.tournaments is for tests
module.exports.init = function (server, options = {}) {
    const tournaments = options.tournaments || makeTournaments();
    const login = passport.authenticate('jwt', { session: false });

    // Answers with what the change returned, or why the rules refuse it. A refusal is a normal
    // answer (200), as the client shows a message only from those.
    const answer = (change) =>
        wrapAsync(async function (req, res) {
            try {
                res.send({ success: true, ...(await change(req)) });
            } catch (err) {
                if (!(err instanceof TournamentError)) {
                    throw err;
                }

                res.send({ success: false, message: err.message });
            }
        });

    server.get(
        '/api/events',
        optionalLogin,
        answer(async ({ user }) => ({
            events: await tournaments.list(user),
            canCreate: TournamentService.canCreate(user)
        }))
    );

    server.get(
        '/api/events/:slug',
        optionalLogin,
        wrapAsync(async function (req, res) {
            const view = await tournaments.view(req.params.slug, req.user);
            if (!view) {
                return res.status(404).send({ success: false, message: 'No such tournament' });
            }

            res.send({ success: true, ...view });
        })
    );

    server.post(
        '/api/events',
        login,
        answer(async ({ user, body }) => ({ slug: await tournaments.create(user, body || {}) }))
    );

    const change = (method, path, action) =>
        server[method](
            `/api/events/:slug${path}`,
            login,
            answer((req) => action(req.params.slug, req.user, req.body || {}, req.params))
        );

    // for the organisers
    change('put', '', (slug, user, body) => tournaments.updateSettings(slug, user, body));
    change('post', '/status', (slug, user, body) => tournaments.setStatus(slug, user, body.action));
    change('post', '/organisers', (slug, user, body) =>
        tournaments.addOrganiser(slug, user, body.username)
    );
    change('delete', '/organisers/:username', (slug, user, body, params) =>
        tournaments.removeOrganiser(slug, user, params.username)
    );
    change('post', '/players', (slug, user, body) =>
        tournaments.addPlayers(slug, user, body.usernames, !!body.invite)
    );
    change('post', '/players/:username', (slug, user, body, params) =>
        tournaments.changePlayer(slug, user, params.username, body.action)
    );

    // for the players
    change('post', '/register', (slug, user) => tournaments.register(slug, user));
    change('post', '/withdraw', (slug, user) => tournaments.withdraw(slug, user));
    change('put', '/deck', (slug, user, body) =>
        tournaments.submitDeck(slug, user, body.deckId, !!body.isPrecon)
    );
};
