const crypto = require('crypto');

// Whether a request has a secret shared with the program that sent it, as its bearer token, compared
// without giving away how much of it is right. Without a secret set no request has it.
function hasSecret(req, secret) {
    const digest = (text) => crypto.createHash('sha256').update(text).digest();
    return (
        !!secret &&
        crypto.timingSafeEqual(digest(req.get('Authorization') || ''), digest(`Bearer ${secret}`))
    );
}

module.exports = { hasSecret };
