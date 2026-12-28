const ConfigService = require('./services/ConfigService');
const { DiscordLinkService } = require('./services/DiscordLinkService');
const DiscordService = require('./services/DiscordService');

let links;

// The lobby's one DiscordLinkService, which the account API and the tournaments share
module.exports = function discordLinks() {
    if (!links) {
        const configService = new ConfigService();
        links = new DiscordLinkService(
            configService,
            new DiscordService(configService.getValue('discord'))
        );
    }

    return links;
};
