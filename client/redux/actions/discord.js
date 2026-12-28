const url = '/api/account/discord';

// The user's Discord account, and whether one can be linked
export function loadDiscord() {
    return {
        types: ['REQUEST_DISCORD', 'RECEIVE_DISCORD'],
        APIParams: { url, cache: false }
    };
}

// When a change is refused, state.api.CHANGE_DISCORD.message says why
function changeDiscord(APIParams) {
    return { types: ['CHANGE_DISCORD', 'DISCORD_CHANGED'], APIParams };
}

// Resolves to the url of Discord's page, where the user approves the link
export const startDiscordLink = () => changeDiscord({ url: `${url}/start`, type: 'POST' });
export const finishDiscordLink = (code, state) =>
    changeDiscord({ url, type: 'POST', data: JSON.stringify({ code, state }) });
export const unlinkDiscord = () => changeDiscord({ url, type: 'DELETE' });
