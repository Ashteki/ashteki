export function imageUrl(cardStub) {
    if (cardStub && cardStub.includes('http')) {
        return cardStub;
    }
    if (cardStub && cardStub.includes('.')) {
        return `https://cdn.ashes.live/images/cards/${cardStub}`;
    }
    return `https://cdn.ashes.live/images/cards/${cardStub}.jpg`;
}

export const getCardBack = (card) => {
    if (card.blood) {
        if (card.controller === 'Dragonborn') {
            return card.blood === 2
                ? 'https://cdn.ashteki.com/ashes/db-back-2.jpg'
                : 'https://cdn.ashteki.com/ashes/db-back-1.jpg';
        }
        return card.blood === 2 ? 'back-blood-2' : 'back-blood-1';
    }
    return card.isConjuration ? 'back-conjuration' : 'back';
};

export function effectUrl(effect) {
    return `/effects/${effect}.svg`;
}

export function tryParseJSON(jsonString) {
    try {
        var retObject = JSON.parse(jsonString);

        // Handle non-exception-throwing cases:
        // Neither JSON.parse(false) or JSON.parse(1234) throw errors, hence the type-checking,
        // but... JSON.parse(null) returns null, and typeof null === "object",
        // so we must check for that, too. Thankfully, null is falsey, so this suffices:
        if (retObject && typeof retObject === 'object') {
            return retObject;
        }
    } catch (e) {
        return false;
    }

    return false;
}

// export function getMessageWithLinks(message) {
//     let tokens = message.split(/\s/);

//     let i = 0;
//     let parts = tokens.map((token) => {
//         if (token.match(urlMatchingRegex)) {
//             return (
//                 <a key={`link-${i++}`} href={token} target='_blank' rel='noopener noreferrer'>
//                     {token}&nbsp;
//                 </a>
//             );
//         }

//         return token + ' ';
//     });

//     return parts;
// }

export const getStandardControlProps = (formProps, controlName) => ({
    name: controlName,
    value: formProps.values[controlName],
    onChange: formProps.handleChange,
    onBlur: formProps.handleBlur,
    isInvalid: formProps.touched[controlName] && !!formProps.errors[controlName]
});

export const rankTypes = [
    { name: 'casual', label: 'Unranked' },
    { name: 'competitive', label: 'Ranked' }
];
export const getRankedLabel = (name) => {
    const type = rankTypes.find((f) => f.name === name);
    return type?.label;
};

export const getGameTypeLabel = (gameType) => {
    switch (gameType) {
        case gameTypes.chimera:
            return 'Chimera';
        case gameTypes.league:
            return 'League';
        case gameTypes.dragonborn:
            return 'Dragonborn';
        case gameTypes.bot:
            return 'Bound Soul';
        default:
            return 'Player';
    }
};

export const gameTypes = Object.freeze({
    pvp: 'pvp',
    chimera: 'chimera',
    dragonborn: 'dragonborn',
    league: 'league',
    bot: 'bot'
});

export const gameFormats = [
    { name: 'precon', label: 'Precon' },
    { name: 'hl2pvp', label: 'Heroic Level 2' },
    { name: 'constructed', label: 'Constructed' },
    { name: 'coaloff', label: 'Coal Off!' },
    { name: 'onecollection', label: 'One Collection Battlebox' }
];

export const soloGameFormats = [
    { name: 'standard', label: 'Solo' },
    { name: 'survival', label: 'Survival' }
];

export const cardSizes = [
    { name: 'small', label: 'small' },
    { name: 'normal', label: 'normal' },
    { name: 'large', label: 'large' },
    { name: 'x-large', label: 'extra-large' },
    // Picks the largest size that fits the board (client/cardSizes.mjs).
    { name: 'auto', label: 'fit to screen' }
];

export const getFormatLabel = (name) => {
    const format =
        gameFormats.find((f) => f.name === name) || soloGameFormats.find((f) => f.name === name);
    return format?.label;
};

/**
 * @param {File} file
 * @returns {Promise<string>}
 */
export const toBase64 = (file) =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result.toString().split(',')[1]);
        reader.onerror = (error) => reject(error);
    });

export const ashesLiveShareUrl = 'https://ashes.live/decks/share/';
export const ashesDbShareUrl = 'https://ashesdb.plaidhatgames.com/decks/share/';

const sizes = ['small', 'normal', 'large', 'x-large'];
export function sizeUp(size) {
    if (size === 'x-large') {
        return 'x-large';
    }
    return sizes[sizes.indexOf(size) + 1];
}
export function sizeDown(size) {
    if (size === 'small') {
        return 'small';
    }
    return sizes[sizes.indexOf(size) - 1];
}
