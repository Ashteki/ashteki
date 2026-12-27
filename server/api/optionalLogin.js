const passport = require('passport');

// For routes that don't need a login but do more for a logged-in user (req.user). A token that has
// expired is still refused, so the client gets a new one.
module.exports = (req, res, next) =>
    req.headers.authorization
        ? passport.authenticate('jwt', { session: false })(req, res, next)
        : next();
