/**
 * A player's year in review, and the whole site's, worked out from the year's game records.
 * server/scripts/game/yearReviews.js reads the games and saves the results.
 *
 * gameFacts takes what is needed from a record, so that its chat (most of it) needn't be kept;
 * yearReviews does the rest. Days and months are in UTC.
 */
const DummyUser = require('./models/DummyUser');
const { Leagues, winnerOf } = require('./leagueGames');

const dummyNames = [
    DummyUser.CHIMERA_USERNAME,
    DummyUser.DRAGONBORN_USERNAME,
    DummyUser.BOT_USERNAME
];

const TopCount = 5;
const CommunityTopCount = 10;
// games with a Phoenixborn before its win rate can be the player's best
const BestMinGames = 5;
// games in which a card was played before it can be the player's signature card
const SignatureMinGames = 5;
// losses to (or wins against) an opponent before they're a nemesis (or the reverse)
const NemesisMinGames = 3;
// a game that took longer was left open: its time isn't counted
const MaxMinutes = 4 * 60;

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isDummy = (player) => dummyNames.includes(player.name) || !!player.botProfile;

/**
 * Finds the card a chat line's text starts with. Undefined for a name that isn't a card's.
 * @param {object[]} cards - card data
 */
function cardFinder(cards) {
    const names = new Set(cards.map((card) => card.name));
    const found = new Map();

    return (text) => {
        if (!found.has(text)) {
            // the longest name first, as one can start with another
            const words = text.trim().split(' ');
            let name;
            for (let count = words.length; count > 0 && !name; count--) {
                const start = words.slice(0, count).join(' ');
                name = names.has(start) ? start : undefined;
            }
            found.set(text, name);
        }

        return found.get(text);
    };
}

// What a player did in a game, by its chat: { plays: { [card]: times }, attacks, faceAttacks }
function chatFacts(chat, player, opponent, findCard) {
    const plays = {};
    let attacks = 0;
    let faceAttacks = 0;
    // a line can start with the dice spent: "natural class die: dan plays Iron Worker"
    const pattern = new RegExp(
        `^(?:[^\\n]*: ?)?${escapeRegex(player.name)} (plays|attacks) ([^\\r\\n]+)`,
        'gm'
    );

    for (const [, verb, text] of (chat || '').matchAll(pattern)) {
        if (verb === 'plays') {
            const card = findCard(text);
            if (card) {
                plays[card] = (plays[card] || 0) + 1;
            }
        } else if (/ with \d+ units/.test(text)) {
            attacks++;
            if (text.startsWith(`${opponent.deck} with `)) {
                faceAttacks++;
            }
        }
    }

    return { plays, attacks, faceAttacks };
}

// The round a game ended in, by its chat: records have only had it since 17 December 2026
function lastRound(chat) {
    const rounds = [...(chat || '').matchAll(/^Round (\d+)\r?$/gm)];
    return rounds.length ? Number(rounds.at(-1)[1]) : undefined;
}

/**
 * What the reviews need from a game's record, or undefined if it doesn't count: one without a
 * winner, or that no person played.
 * @param {object} game - its record in the games collection, with its chat
 * @param {function} findCard - from cardFinder
 */
function gameFacts(game, findCard) {
    const winner = winnerOf(game);
    if (!winner || game.winReason === 'Agreement' || game.players.every(isDummy)) {
        return undefined;
    }

    const startedAt = new Date(game.startedAt);
    const minutes = (new Date(game.finishedAt) - startedAt) / 60000;
    const label = (game.label || '').toLowerCase();

    return {
        gameId: game.gameId,
        startedAt,
        minutes: minutes > 0 && minutes <= MaxMinutes ? minutes : undefined,
        round: game.round || lastRound(game.chat),
        winner,
        winReason: game.winReason,
        solo: !!game.solo || game.players.some(isDummy),
        ranked: game.gameType === 'competitive',
        league: Object.hasOwn(Leagues, label) ? label : undefined,
        tournament: game.pairing?.tournament,
        players: game.players.map((player, i) => ({
            name: player.name,
            dummy: isDummy(player),
            phoenixborn: player.deck,
            deckid: player.deckid && String(player.deckid),
            deckName: player.deckName,
            wounds: player.wounds,
            dice: player.totalDiceSpend || 0,
            meditated: player.medCount || 0,
            ...chatFacts(game.chat, player, game.players[1 - i], findCard)
        }))
    };
}

const sum = (list, valueOf) => list.reduce((total, item) => total + (valueOf(item) || 0), 0);
const rate = (wins, games) => (games ? Math.round((wins / games) * 100) : undefined);

// The item with the highest value, the first of equals. Those without a value are left out.
function best(list, valueOf) {
    let top;
    let topValue = -Infinity;
    for (const item of list) {
        const value = valueOf(item);
        if (value !== undefined && value > topValue) {
            top = item;
            topValue = value;
        }
    }

    return top;
}

// [{ name, games, wins }], the most games first
function tally(entries, nameOf) {
    const counts = new Map();
    for (const entry of entries) {
        const name = nameOf(entry);
        if (name) {
            const count = counts.get(name) || { name, games: 0, wins: 0 };
            count.games++;
            count.wins += entry.won ? 1 : 0;
            counts.set(name, count);
        }
    }

    return [...counts.values()].sort(
        (a, b) => b.games - a.games || b.wins - a.wins || (a.name < b.name ? -1 : 1)
    );
}

// [{ name, plays, games }] of the cards played, the most plays first
function tallyCards(entries) {
    const counts = new Map();
    for (const { me } of entries) {
        for (const [name, plays] of Object.entries(me.plays)) {
            const count = counts.get(name) || { name, plays: 0, games: 0 };
            count.plays += plays;
            count.games++;
            counts.set(name, count);
        }
    }

    return [...counts.values()].sort(
        (a, b) => b.plays - a.plays || b.games - a.games || (a.name < b.name ? -1 : 1)
    );
}

function calendar(games) {
    const months = Array(12).fill(0);
    const days = {};
    for (const { startedAt } of games) {
        months[startedAt.getUTCMonth()]++;
        const day = startedAt.toISOString().slice(0, 10);
        days[day] = (days[day] || 0) + 1;
    }

    const busiest = best(Object.entries(days), ([, count]) => count);
    return {
        months,
        daysPlayed: Object.keys(days).length,
        busiestDay: busiest && { date: busiest[0], games: busiest[1] }
    };
}

function longestStreak(entries) {
    let longest = 0;
    let current = 0;
    for (const { won } of entries) {
        current = won ? current + 1 : 0;
        longest = Math.max(longest, current);
    }

    return longest;
}

const record = (entries) => ({
    games: entries.length,
    wins: entries.filter((entry) => entry.won).length
});

// A game to name in a review
const gameSummary = ({ game, me, opponent, won }) => ({
    gameId: game.gameId,
    date: game.startedAt,
    minutes: game.minutes && Math.round(game.minutes),
    rounds: game.round,
    phoenixborn: me.phoenixborn,
    opponent: opponent.name,
    opponentPhoenixborn: opponent.phoenixborn,
    won
});

// A player's games against the computer
function soloReview(entries) {
    return { ...record(entries), opponents: tally(entries, (entry) => entry.opponent.name) };
}

/**
 * @param {object[]} all - a player's games, oldest first: { game, me, opponent, won }
 * @param {Map} lives - Phoenixborn's life by name
 */
function playerReview(all, lives) {
    const entries = all.filter((entry) => !entry.game.solo);
    const games = entries.map((entry) => entry.game);
    const { wins } = record(entries);
    const phoenixborn = tally(entries, (entry) => entry.me.phoenixborn);
    const opponents = tally(entries, (entry) => entry.opponent.name);
    const cards = tallyCards(entries);

    // by id, as decks can have the same name, and a deck's name can change
    const deckNames = new Map(entries.map(({ me }) => [me.deckid, me.deckName]));
    const decks = tally(entries, (entry) => entry.me.deckid).map(({ name, ...counts }) => ({
        name: deckNames.get(name),
        ...counts
    }));

    const lifeLeft = ({ me }) => {
        const left = lives.get(me.phoenixborn) - me.wounds;
        return left > 0 ? left : undefined;
    };
    // won by damage: an early concession isn't a fast win, nor one close
    const damageWins = entries.filter(({ won, game }) => won && game.winReason === 'damage');
    const fastest = best(damageWins, ({ game }) => game.minutes && -game.minutes);
    const closest = best(damageWins, (entry) => lifeLeft(entry) && -lifeLeft(entry));
    const longest = best(entries, ({ game }) => game.minutes);
    const losses = ({ games, wins }) => games - wins;

    return {
        games: entries.length,
        wins,
        losses: entries.length - wins,
        winRate: rate(wins, entries.length),
        ranked: record(entries.filter(({ game }) => game.ranked)),
        leagues: Object.fromEntries(
            Object.keys(Leagues).map((tag) => [
                tag,
                record(entries.filter(({ game }) => game.league === tag))
            ])
        ),
        tournaments: record(entries.filter(({ game }) => game.tournament)),
        ...calendar(games),
        minutes: Math.round(sum(games, (game) => game.minutes)),
        longestStreak: longestStreak(entries),
        longestGame: longest && gameSummary(longest),
        fastestWin: fastest && gameSummary(fastest),
        closestWin: closest && { ...gameSummary(closest), lifeLeft: lifeLeft(closest) },
        phoenixborn: {
            different: phoenixborn.length,
            top: phoenixborn.slice(0, TopCount),
            best: best(phoenixborn, ({ games, wins }) =>
                games >= BestMinGames && wins ? wins / games : undefined
            )
        },
        decks: { different: decks.length, top: decks.slice(0, TopCount) },
        opponents: {
            different: opponents.length,
            rival: opponents[0],
            nemesis: best(opponents, (opponent) =>
                losses(opponent) >= NemesisMinGames ? losses(opponent) : undefined
            ),
            mostBeaten: best(opponents, ({ wins }) => (wins >= NemesisMinGames ? wins : undefined))
        },
        cards: {
            played: sum(cards, (card) => card.plays),
            different: cards.length,
            top: cards.slice(0, TopCount)
        },
        diceSpent: sum(entries, ({ me }) => me.dice),
        meditated: sum(entries, ({ me }) => me.meditated),
        attacks: sum(entries, ({ me }) => me.attacks),
        phoenixbornAttacks: sum(entries, ({ me }) => me.faceAttacks),
        solo: soloReview(all.filter((entry) => entry.game.solo))
    };
}

/**
 * The card a player plays much more than others do: of those they played in enough games, the one
 * with the highest share of their games times the log of how many times the others' share that is.
 * So neither a card everyone plays nor one they hardly played themselves.
 * @param {object[]} mine - the player's tallyCards
 * @param {number} games - how many games they played
 * @param {Map} everyone - how many times a card was played in a game by a player, all players'
 * @param {number} seats - how many players all the games had, counting one in each game
 */
function signatureCard(mine, games, everyone, seats) {
    const score = (card) => {
        const share = card.games / games;
        // as if one more player had played it, as it may be that no one else did
        const others = (everyone.get(card.name) - card.games + 1) / (seats - games + 1);
        return share * Math.log(share / others);
    };

    return best(mine, (card) => {
        const value = card.games >= SignatureMinGames ? score(card) : undefined;
        return value > 0 ? value : undefined;
    });
}

// Each name's place by its count: { rank, of }, equal counts sharing the better one
function ranks(counts) {
    const sorted = [...counts.values()].sort((a, b) => b - a);
    return new Map(
        [...counts].map(([name, count]) => [
            name,
            { rank: sorted.indexOf(count) + 1, of: sorted.length }
        ])
    );
}

// The whole site's year, without the players' names
function communityReview(facts, entries, cards) {
    const games = facts.filter((game) => !game.solo);
    const people = entries.filter((entry) => !entry.game.solo);
    const longest = best(games, (game) => game.minutes);
    const cardTally = tallyCards(people);
    const names = new Set(cards.map((card) => card.name));

    return {
        games: games.length,
        soloGames: facts.length - games.length,
        players: new Set(entries.map(({ me }) => me.name)).size,
        ...calendar(games),
        minutes: Math.round(sum(games, (game) => game.minutes)),
        longestGame: longest && { minutes: Math.round(longest.minutes), rounds: longest.round },
        // only those in the card data given, which leaves out unreleased ones
        phoenixborn: tally(people, ({ me }) => names.has(me.phoenixborn) && me.phoenixborn).slice(
            0,
            CommunityTopCount
        ),
        cards: {
            played: sum(cardTally, (card) => card.plays),
            top: cardTally.slice(0, CommunityTopCount)
        },
        diceSpent: sum(people, ({ me }) => me.dice),
        meditated: sum(people, ({ me }) => me.meditated),
        attacks: sum(people, ({ me }) => me.attacks),
        phoenixbornAttacks: sum(people, ({ me }) => me.faceAttacks)
    };
}

/**
 * Everyone's year, from its games. Figures are of games between people, but for `solo`.
 * @param {object[]} facts - from gameFacts
 * @param {object[]} cards - card data
 * @returns {{ players: Map<string, object>, community: object }} players by name
 */
function yearReviews(facts, cards) {
    const sorted = [...facts].sort((a, b) => a.startedAt - b.startedAt);
    const entries = sorted.flatMap((game) =>
        game.players
            .map((me, i) => ({
                game,
                me,
                opponent: game.players[1 - i],
                won: me.name === game.winner
            }))
            .filter(({ me }) => !me.dummy)
    );
    const byPlayer = new Map();
    for (const entry of entries) {
        const { name } = entry.me;
        if (!byPlayer.has(name)) {
            byPlayer.set(name, []);
        }
        byPlayer.get(name).push(entry);
    }

    const people = entries.filter((entry) => !entry.game.solo);
    const everyone = new Map(tallyCards(people).map(({ name, games }) => [name, games]));
    const lives = new Map(
        cards.filter(({ type }) => type === 'Phoenixborn').map(({ name, life }) => [name, life])
    );

    const gameRanks = ranks(
        new Map(tally(people, ({ me }) => me.name).map((p) => [p.name, p.games]))
    );
    const phoenixbornRanks = new Map(
        tally(people, ({ me }) => me.phoenixborn).map(({ name }) => {
            const theirs = people.filter(({ me }) => me.phoenixborn === name);
            const counts = tally(theirs, ({ me }) => me.name).map((p) => [p.name, p.games]);
            return [name, ranks(new Map(counts))];
        })
    );

    const players = new Map();
    for (const [name, all] of byPlayer) {
        const review = playerReview(all, lives);
        const mine = tallyCards(all.filter((entry) => !entry.game.solo));
        review.cards.signature = signatureCard(mine, review.games, everyone, people.length);
        // among all players by games played, and for each top Phoenixborn among those who played it
        review.gamesRank = gameRanks.get(name);
        review.phoenixborn.top = review.phoenixborn.top.map((phoenixborn) => ({
            ...phoenixborn,
            rank: phoenixbornRanks.get(phoenixborn.name).get(name)
        }));
        players.set(name, review);
    }

    return { players, community: communityReview(sorted, entries, cards) };
}

module.exports = { cardFinder, gameFacts, yearReviews };
