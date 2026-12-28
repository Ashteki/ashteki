const discordLinks = require('./discordLinks');
const ConfigService = require('./services/ConfigService');
const AshesCardService = require('./services/AshesCardService');
const AshesDeckService = require('./services/AshesDeckService');
const AshesGameService = require('./services/AshesGameService');
const DeckLikeService = require('./services/DeckLikeService');
const EventService = require('./services/EventService');
const PublishedDeckService = require('./services/PublishedDeckService');
const SharedDeckService = require('./services/SharedDeckService');
const { TournamentService } = require('./services/TournamentService');
const UserService = require('./services/AshesUserService');

let service;

// The lobby's one TournamentService: it makes the changes to an event one at a time, so the API and
// the regular check of the players' Discord membership have to share it
module.exports = function tournaments() {
    if (!service) {
        const configService = new ConfigService();
        const deckService = new AshesDeckService(configService);
        service = new TournamentService({
            eventService: new EventService(configService),
            userService: new UserService(configService),
            deckService,
            cardService: new AshesCardService(configService),
            publishedDecks: new PublishedDeckService(
                new SharedDeckService(configService),
                deckService,
                new AshesGameService(configService),
                new DeckLikeService(configService)
            ),
            discordLinks: discordLinks()
        });
    }

    return service;
};
