// A rule that was broken, with a message for the user
class TournamentError extends Error {}

function refuse(message) {
    throw new TournamentError(message);
}

module.exports = { TournamentError, refuse };
