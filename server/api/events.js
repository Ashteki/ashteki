const passport = require('passport');

const optionalLogin = require('./optionalLogin');
const { wrapAsync } = require('../util.js');
const makeTournaments = require('../tournaments');
const { TournamentError, TournamentService } = require('../services/TournamentService');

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

    const { rounds } = tournaments;
    change('post', '/rounds/draft', (slug, user, body) => rounds.draft(slug, user, body));
    change('post', '/rounds', (slug, user, body) => rounds.publish(slug, user, body));
    change('put', '/rounds', (slug, user, body) => rounds.setDeadline(slug, user, body.deadline));
    change('post', '/rounds/close', (slug, user) => rounds.close(slug, user));
    change('put', '/matches/:id', (slug, user, body, params) =>
        rounds.setResult(slug, user, params.id, body)
    );

    // for the players
    server.get(
        '/api/account/matches',
        login,
        answer(async ({ user }) => ({ matches: await rounds.mine(user) }))
    );
    change('post', '/register', (slug, user) => tournaments.register(slug, user));
    change('post', '/withdraw', (slug, user) => tournaments.withdraw(slug, user));
    change('put', '/deck', (slug, user, body) =>
        tournaments.submitDeck(slug, user, body.deckId, !!body.isPrecon)
    );
};
