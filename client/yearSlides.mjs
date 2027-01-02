/**
 * The slides of a player's year in review (/wrapped/<year>), from the figures the server works out
 * (server/yearReview.js). Each has its own minimum, so that no slide is about next to nothing, and
 * win rates, ranks and records are only told when they're good.
 *
 * A slide: { id, kicker, big, title, lines: [text], rows: [[name, value]], art: [card name],
 * months: [games], backdrop: a card's name, for a slide without art,
 * logo: true for the cover, die: a magic, in place of art, dice: [{ magic, share }] }, all but id and title optional.
 */

const MinGames = 3;
// a player with fewer slides of their own gets only the first, and the site's
const MinOwnSlides = 2;
const TopShare = 0.25;
const TopPlaces = 10;
// out of how many players a place with a Phoenixborn says something
const MinRanked = 10;

// each slide's colours, one of Wrapped.scss's: a magic's, ember or the cover's
const colours = {
    cover: 'ascendancy',
    intro: 'divine',
    phoenixborn: 'ember',
    deck: 'illusion',
    card: 'sympathy',
    opponents: 'ceremonial',
    chimera: 'natural',
    dragonborn: 'ember',
    bot: 'artifice',
    leagues: 'divine',
    moments: 'charm',
    numbers: 'astral',
    summary: 'ember',
    community: 'sympathy',
    favourites: 'divine'
};

// The magic a card costs, or else has on it or uses. Undefined for one with basic costs alone
function magicOf(card) {
    const costs = (cost) => Object.keys(cost || {}).map((key) => key.split(':')[0]);
    return [...costs(card?.magicCost), ...(card?.dice || []), ...costs(card?.effectMagicCost)].find(
        (magic) => magic !== 'basic'
    );
}

/**
 * A slide's colours. Those about a Phoenixborn or a card have its magic's.
 * @param {object} [card] - the card data of the slide's art
 */
export const colourOf = ({ id, die }, card) =>
    die || (['phoenixborn', 'card'].includes(id) && magicOf(card)) || colours[id];

const number = (value) => Math.round(value).toLocaleString('en');
const count = (value, noun, plural = `${noun}s`) =>
    `${number(value)} ${value === 1 ? noun : plural}`;
const times = (value) => (value === 1 ? 'once' : value === 2 ? 'twice' : `${number(value)} times`);
const list = (names) =>
    names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];

export function ordinal(value) {
    const ending = { one: 'st', two: 'nd', few: 'rd', other: 'th' };
    return value + ending[new Intl.PluralRules('en', { type: 'ordinal' }).select(value)];
}

const duration = (minutes) =>
    minutes < 120 ? count(minutes, 'minute') : count(Math.round(minutes / 60), 'hour');

const goodRecord = ({ games, wins }) => wins > 0 && wins / games >= 0.5;
const level = (code) => (code === 'H' ? 'Heroic' : 'Standard');

// "the most", "the 2nd most", for the first few; undefined for the others
const place = (rank) => (rank === 1 ? 'the most' : `the ${ordinal(rank)} most`);

// a deck's name, unless it has none or the one a new deck starts with
export const deckTitle = ({ name, phoenixborn }) =>
    name && !/^new deck$/i.test(name.trim()) ? name : `Your ${phoenixborn} deck`;

function rankLine({ gamesRank }, kind) {
    if (!gamesRank) {
        return undefined;
    }

    const { rank, of } = gamesRank;
    const share = rank / of;
    if (share > TopShare) {
        return undefined;
    }

    return rank <= TopPlaces
        ? `You played ${place(rank)} ${kind} on the site`
        : `You're in the top ${Math.ceil(share * 100)}% of players by ${kind}`;
}

const coverSlide = (year, username) => ({
    id: 'cover',
    big: String(year),
    title: username ? `${username}'s year in Ashes` : 'The year in Ashes',
    logo: true
});

function introSlide(review, year, main) {
    const { solo } = review;
    const total = review.games + solo.games;

    return {
        id: 'intro',
        kicker: `Your ${year}`,
        big: number(total),
        title: total === 1 ? 'game of Ashes' : 'games of Ashes',
        lines: [
            `${duration(review.minutes + solo.minutes)} of play`,
            review.games > 0 &&
                solo.games > 0 &&
                `${number(review.games)} against people, ${number(solo.games)} against the computer`,
            rankLine(main, main === solo ? 'solo games' : 'games against people')
        ],
        months: review.months.map((games, i) => games + solo.months[i])
    };
}

function phoenixbornSlide({ phoenixborn }) {
    const [top] = phoenixborn.top;
    if (!top || top.games < MinGames) {
        return undefined;
    }

    const { best } = phoenixborn;
    const ranked = top.rank.rank <= TopPlaces && top.rank.of >= MinRanked;

    return {
        id: 'phoenixborn',
        kicker: 'Your Phoenixborn',
        title: top.name,
        lines: [
            `${count(top.games, 'game')}${goodRecord(top) ? `, ${count(top.wins, 'win')}` : ''}`,
            ranked &&
                top.rank.rank / top.rank.of <= TopShare &&
                `${place(top.rank.rank).replace('the', 'The')} games with them on the site`,
            best &&
                best.name !== top.name &&
                goodRecord(best) &&
                `Your best results were with ${best.name}: ${count(best.wins, 'win')} in ${number(best.games)}`,
            phoenixborn.different > 1 &&
                `You played ${number(phoenixborn.different)} different Phoenixborn`
        ],
        art: [top.name]
    };
}

function deckSlide({ decks }) {
    const [top] = decks.top;
    if (!top || top.games < MinGames) {
        return undefined;
    }

    return {
        id: 'deck',
        kicker: 'Your deck',
        title: deckTitle(top),
        lines: [
            `${count(top.games, 'game')}${goodRecord(top) ? `, ${count(top.wins, 'win')}` : ''}`,
            decks.different > 1 && `One of ${number(decks.different)} decks you played`
        ],
        art: [top.phoenixborn]
    };
}

function cardSlide({ cards }) {
    const { signature, top } = cards;
    const card = signature || top[0];
    if (!card || card.games < MinGames) {
        return undefined;
    }

    const others = top.filter(({ name }) => name !== card.name).slice(0, 3);
    return {
        id: 'card',
        kicker: signature ? 'Your signature card' : 'Your most played card',
        title: card.name,
        lines: [
            `Played ${times(card.plays)}`,
            signature && 'You play it far more than others do',
            others.length > 0 &&
                `${signature ? 'You also played a lot of' : 'Next came'} ${list(others.map(({ name }) => name))}`
        ],
        art: [card.name]
    };
}

const capitalised = (text) => text[0].toUpperCase() + text.slice(1);

function diceSlide({ dice }) {
    if (!dice || dice.games < MinGames || !dice.top.length) {
        return undefined;
    }

    const [top] = dice.top;
    const share = ({ games }) => Math.round((games / dice.games) * 100);

    return {
        id: 'dice',
        kicker: 'Your dice',
        title: capitalised(top.magic),
        lines: [
            dice.top.length > 1
                ? `In your deck in ${share(top)}% of your games`
                : 'In your deck in every game'
        ],
        die: top.magic,
        dice: dice.top.slice(0, 5).map((type) => ({ magic: type.magic, share: share(type) }))
    };
}

function opponentsSlide({ opponents }) {
    const { rival, toughest, mostBeaten, different } = opponents;
    if (!rival || rival.games < MinGames) {
        return undefined;
    }

    return {
        id: 'opponents',
        kicker: 'Your rival',
        title: rival.name,
        lines: [
            `You played each other ${times(rival.games)}`,
            toughest && `Your toughest opponent was ${toughest.name}`,
            mostBeaten && `You beat ${mostBeaten.name} ${times(mostBeaten.wins)}`,
            different > 1 && `You played ${number(different)} different people`
        ]
    };
}

function chimeraSlide({ chimeras, survival }) {
    const [top] = chimeras.top;
    const { hardestWin } = chimeras;
    if (!top || chimeras.games < MinGames) {
        return undefined;
    }

    return {
        id: 'chimera',
        kicker: 'Chimera hunter',
        big: number(chimeras.games),
        title: 'Chimera battles',
        lines: [
            chimeras.wins > 0 && `You won ${number(chimeras.wins)} of them`,
            chimeras.top.length > 1 && `You met ${top.name} most: ${times(top.games)}`,
            hardestWin &&
                `Your hardest win: ${hardestWin.name}, ${level(hardestWin.level)} ${hardestWin.stage || 1}`,
            survival.best &&
                survival.best.score > 0 &&
                `Your best survival score was ${number(survival.best.score)}, against ${survival.best.name}`
        ],
        art: [top.name]
    };
}

function dragonbornSlide({ dragonborn }) {
    const [top] = dragonborn.top;
    const { hardestWin } = dragonborn;
    if (!top || dragonborn.games < MinGames) {
        return undefined;
    }

    return {
        id: 'dragonborn',
        kicker: 'Facing the Dragonborn',
        big: number(dragonborn.games),
        title: 'Dragonborn battles',
        lines: [
            dragonborn.wins === 1
                ? 'And you beat one!'
                : dragonborn.wins > 1 && `You won ${number(dragonborn.wins)} of them`,
            dragonborn.top.length > 1 && `You met ${top.name} most: ${times(top.games)}`,
            hardestWin?.threat > 0 &&
                `Your hardest win: ${hardestWin.name} with ${number(hardestWin.threat)} added threat`
        ],
        art: [top.name]
    };
}

function botSlide({ bot }) {
    if (bot.games < MinGames) {
        return undefined;
    }

    return {
        id: 'bot',
        kicker: 'You against the bot',
        title: 'Bound Soul',
        lines: [
            `You played it ${times(bot.games)}`,
            bot.wins > 0 &&
                (bot.wins === bot.games ? 'And won every time' : `And won ${times(bot.wins)}`)
        ]
    };
}

function leaguesSlide({ leagues, tournaments }) {
    const rows = [
        ['Phoenix League', leagues.phx],
        ['First Five League', leagues.ffl],
        ['Tournaments', tournaments]
    ]
        .filter(([, { games }]) => games > 0)
        .map(([name, { games, wins }]) => [
            name,
            `${count(games, 'game')}${wins > 0 ? `, ${count(wins, 'win')}` : ''}`
        ]);

    return rows.length ? { id: 'leagues', title: 'You took part', rows } : undefined;
}

function momentsSlide(main) {
    const { longestStreak, closestWin, fastestWin, busiestDay } = main;
    const day =
        busiestDay &&
        new Date(busiestDay.date).toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'long',
            timeZone: 'UTC'
        });
    const rows = [
        longestStreak >= MinGames && ['Winning streak', count(longestStreak, 'game')],
        closestWin?.lifeLeft <= 3 && [
            'Closest win',
            `${number(closestWin.lifeLeft)} life left, against ${foeName(closestWin)}`
        ],
        fastestWin && [
            'Fastest win',
            `${count(fastestWin.minutes, 'minute')}, against ${foeName(fastestWin)}`
        ],
        busiestDay?.games >= MinGames && [
            'Busiest day',
            `${day}: ${count(busiestDay.games, 'game')}`
        ]
    ].filter(Boolean);

    return rows.length > 1 ? { id: 'moments', title: 'Your best moments', rows } : undefined;
}

// A person's name, but for the computer the Chimera's or Dragonborn's
const foeName = ({ opponent, opponentPhoenixborn }) =>
    ['Chimera', 'Dragonborn'].includes(opponent) ? opponentPhoenixborn : opponent;

function numbersSlide(review) {
    const total = (valueOf) => valueOf(review) + valueOf(review.solo);
    const cards = total(({ cards }) => cards.played);
    if (cards < 50) {
        return undefined;
    }

    return {
        id: 'numbers',
        title: 'By the numbers',
        rows: [
            ['Cards played', number(cards)],
            ['Dice spent', number(total(({ diceSpent }) => diceSpent))],
            ['Attacks', number(total(({ attacks }) => attacks))],
            ['Cards and dice meditated', number(total(({ meditated }) => meditated))]
        ]
    };
}

// What to take a picture of: without other players' names
function summarySlide(review, year, username, main) {
    const [phoenixborn] = main.phoenixborn.top;
    const card = main.cards.signature || main.cards.top[0];
    const [deck] = main.decks.top;

    return {
        id: 'summary',
        kicker: `Ashteki ${year}`,
        title: username,
        rows: [
            ['Games', number(review.games + review.solo.games)],
            ['Time played', duration(review.minutes + review.solo.minutes)],
            phoenixborn && ['Phoenixborn', phoenixborn.name],
            card && [main.cards.signature ? 'Signature card' : 'Top card', card.name],
            deck && ['Deck', deckTitle(deck)],
            main.longestStreak >= MinGames && ['Winning streak', count(main.longestStreak, 'game')]
        ].filter(Boolean),
        art: phoenixborn && [phoenixborn.name]
    };
}

function communitySlides(community, year) {
    const { solo } = community;
    const [people] = community.phoenixborn;
    const [alone] = solo.phoenixborn;
    const [foe] = solo.foes;
    const days = (community.minutes + solo.minutes) / (24 * 60);

    return [
        {
            id: 'community',
            kicker: `Everyone's ${year}`,
            big: number(community.games + solo.games),
            title: 'games on Ashteki',
            lines: [
                `${count(community.players, 'player')}, and ${count(Math.round(days), 'day')} of play`,
                `${number(community.games)} against people, ${number(solo.games)} against the computer`,
                `${number(community.diceSpent)} dice spent between people`
            ]
        },
        {
            id: 'favourites',
            kicker: `Everyone's ${year}`,
            title: 'The favourites',
            rows: [
                people && ['Against people', people.name],
                alone && ['Against the computer', alone.name],
                foe && ['Foe', foe.name],
                community.cards.top[0] && ['Card', community.cards.top[0].name],
                community.dice?.top[0] && ['Dice', capitalised(community.dice.top[0].magic)]
            ].filter(Boolean),
            art: [...new Set([people, alone, foe].filter(Boolean).map(({ name }) => name))]
        }
    ];
}

/**
 * @param {object} review - the player's year, or null if they have none
 * @param {object} community - the site's
 * @param {number|string} year
 * @param {string} username
 */
export function yearSlides(review, community, year, username) {
    const slides = [coverSlide(year, review && username)];
    if (review) {
        // what they played most comes first, and is what the slides on their play are about
        const { solo } = review;
        const mostlySolo = solo.games > review.games;
        const main = mostlySolo ? solo : review;
        const computer = [chimeraSlide(solo), dragonbornSlide(solo), botSlide(solo)];
        const people = [opponentsSlide(review), leaguesSlide(review)];
        const own = [
            phoenixbornSlide(main),
            deckSlide(main),
            cardSlide(main),
            diceSlide(main),
            ...(mostlySolo ? [...computer, ...people] : [...people, ...computer]),
            momentsSlide(main),
            numbersSlide(review)
        ].filter(Boolean);

        slides.push(introSlide(review, year, main));
        if (own.length >= MinOwnSlides) {
            slides.push(...own, summarySlide(review, year, username, main));
        }
    }

    // behind the slides without a card of their own: the player's Phoenixborn in turn, then the
    // site's favourite foe
    const played = review
        ? [review, review.solo]
              .sort((a, b) => b.games - a.games)
              .flatMap(({ phoenixborn }) => phoenixborn.top.map(({ name }) => name))
        : [];
    const backdrops = [...new Set(played)];
    const plain = slides.filter(({ art, logo }) => !art && !logo);
    const backdropOf = (slide) =>
        plain.includes(slide)
            ? backdrops[plain.indexOf(slide) % backdrops.length]
            : community.solo.foes[0]?.name;

    return [...slides, ...communitySlides(community, year)].map((slide) => ({
        ...slide,
        lines: (slide.lines || []).filter(Boolean),
        ...(!slide.art && !slide.logo && { backdrop: backdropOf(slide) })
    }));
}
