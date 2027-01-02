const passport = require('passport');

const ConfigService = require('../services/ConfigService.js');
const YearReviewService = require('../services/YearReviewService');
const { wrapAsync } = require('../util.js');

// options has the service for tests
module.exports.init = function (server, options = {}) {
    const service = options.yearReviewService || new YearReviewService(new ConfigService());

    // The logged-in user's own year, as it names their opponents, and the site's
    server.get(
        '/api/wrapped/:year',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            const { review, community } = await service.find(
                Number(req.params.year),
                req.user.username
            );
            res.send({ success: true, review, community });
        })
    );
};
