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
// losses to (or wins against) an opponent before they can be the toughest (or the most beaten)
const OpponentMinGames = 3;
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
        // can't be won: how much damage was done is the score
        survival: game.gameFormat === 'survival',
        players: game.players.map((player, i) => ({
            name: player.name,
            dummy: isDummy(player),
            phoenixborn: player.deck,
            deckid: player.deckid && String(player.deckid),
            deckName: player.deckName,
            // league games keep their decks; the script looks up the others'
            dicepool: game.decks?.find((deck) => deck.player === player.name)?.dicepool,
            wounds: player.wounds,
            // a Chimera's level (S or H) and stage, and a Dragonborn's added threat
            level: player.level,
            stage: Number(player.stage) || undefined,
            threat: Number(player.addedThreat) || 0,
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

/**
 * How often each type of dice was in the deck played: { games, top: [{ magic, games, dice }] }, the
 * type in most games first. games is how many had a deck whose dice are known.
 */
function tallyDice(entries) {
    const known = entries.filter(({ me }) => me.dicepool?.length);
    const counts = new Map();
    for (const { me } of known) {
        for (const { magic, count } of me.dicepool) {
            if (count > 0) {
                const type = counts.get(magic) || { magic, games: 0, dice: 0 };
                type.games++;
                type.dice += count;
                counts.set(magic, type);
            }
        }
    }

    return {
        games: known.length,
        top: [...counts.values()].sort(
            (a, b) => b.games - a.games || b.dice - a.dice || (a.magic < b.magic ? -1 : 1)
        )
    };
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

/**
 * The opponents to name, each a different one: the one played most, then the one who won the
 * largest share of their games, then the one beaten most.
 */
function opponentsReview(entries) {
    const opponents = tally(entries, (entry) => entry.opponent.name);
    const [rival, ...others] = opponents;
    const toughest = best(others, ({ games, wins }) =>
        games - wins >= OpponentMinGames ? (games - wins) / games : undefined
    );
    const mostBeaten = best(others, (opponent) =>
        opponent !== toughest && opponent.wins >= OpponentMinGames ? opponent.wins : undefined
    );

    return { different: opponents.length, rival, toughest, mostBeaten };
}

/**
 * The figures that games against people and against the computer both have
 * @param {object[]} entries - a player's games, oldest first: { game, me, opponent, won }
 * @param {Map} lives - Phoenixborn's life by name
 */
function playReview(entries, lives) {
    const games = entries.map((entry) => entry.game);
    const winnable = entries.filter(({ game }) => !game.survival);
    const { wins } = record(winnable);
    const phoenixborn = tally(entries, (entry) => entry.me.phoenixborn);
    const cards = tallyCards(entries);

    // by id, as decks can have the same name, and a deck's name can change. One saved without a
    // name has only its Phoenixborn
    const deckDetails = new Map();
    for (const { me } of entries) {
        const name = me.deckName || deckDetails.get(me.deckid)?.name;
        deckDetails.set(me.deckid, { name, phoenixborn: me.phoenixborn });
    }
    // copies of a deck, with its name and Phoenixborn, count as the same one
    const deckKey = ({ me }) => {
        const { name, phoenixborn } = deckDetails.get(me.deckid);
        return me.deckid && (name ? `${name}\n${phoenixborn}` : me.deckid);
    };
    const byKey = new Map(entries.map((entry) => [deckKey(entry), entry.me.deckid]));
    const decks = tally(entries, deckKey).map(({ name: key, ...counts }) => ({
        ...deckDetails.get(byKey.get(key)),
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

    return {
        games: entries.length,
        wins,
        losses: winnable.length - wins,
        winRate: rate(wins, winnable.length),
        ...calendar(games),
        minutes: Math.round(sum(games, (game) => game.minutes)),
        longestStreak: longestStreak(winnable),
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
        dice: tallyDice(entries),
        cards: {
            played: sum(cards, (card) => card.plays),
            different: cards.length,
            top: cards.slice(0, TopCount)
        },
        diceSpent: sum(entries, ({ me }) => me.dice),
        meditated: sum(entries, ({ me }) => me.meditated),
        attacks: sum(entries, ({ me }) => me.attacks),
        phoenixbornAttacks: sum(entries, ({ me }) => me.faceAttacks)
    };
}

// A player's games against people
function peopleReview(entries, lives) {
    return {
        ...playReview(entries, lives),
        ranked: record(entries.filter(({ game }) => game.ranked)),
        leagues: Object.fromEntries(
            Object.keys(Leagues).map((tag) => [
                tag,
                record(entries.filter(({ game }) => game.league === tag))
            ])
        ),
        tournaments: record(entries.filter(({ game }) => game.tournament)),
        opponents: opponentsReview(entries)
    };
}

// A player's games against the computer
function soloReview(entries, lives) {
    const against = (name) => entries.filter(({ opponent }) => opponent.name === name);
    const chimeras = against(DummyUser.CHIMERA_USERNAME);
    const survival = chimeras.filter(({ game }) => game.survival);
    const standard = chimeras.filter(({ game }) => !game.survival);
    const dragonborn = against(DummyUser.DRAGONBORN_USERNAME);

    // any stage of Heroic above any of Standard
    const difficulty = ({ opponent }) => (opponent.level === 'H' ? 10 : 0) + (opponent.stage || 1);
    const hardestChimera = best(standard, (entry) => (entry.won ? difficulty(entry) : undefined));
    const hardestDragonborn = best(dragonborn, ({ won, opponent }) =>
        won ? opponent.threat : undefined
    );
    // as My Results has it: a concession has no score
    const bestSurvival = best(survival, ({ game, opponent }) =>
        game.winReason === 'concede' ? undefined : opponent.wounds
    );
    const foeTally = (list) => tally(list, ({ opponent }) => opponent.phoenixborn);

    return {
        ...playReview(entries, lives),
        chimeras: {
            ...record(standard),
            top: foeTally(standard),
            hardestWin: hardestChimera && {
                name: hardestChimera.opponent.phoenixborn,
                level: hardestChimera.opponent.level,
                stage: hardestChimera.opponent.stage
            }
        },
        survival: {
            games: survival.length,
            best: bestSurvival && {
                name: bestSurvival.opponent.phoenixborn,
                score: bestSurvival.opponent.wounds,
                phoenixborn: bestSurvival.me.phoenixborn
            }
        },
        dragonborn: {
            ...record(dragonborn),
            top: foeTally(dragonborn),
            hardestWin: hardestDragonborn && {
                name: hardestDragonborn.opponent.phoenixborn,
                threat: hardestDragonborn.opponent.threat
            }
        },
        bot: record(against(DummyUser.BOT_USERNAME))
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

const countPlayers = (entries) => new Set(entries.map(({ me }) => me.name)).size;

// The whole site's year, without the players' names
function communityReview(facts, entries, cards) {
    const games = facts.filter((game) => !game.solo);
    const people = entries.filter((entry) => !entry.game.solo);
    const solo = entries.filter((entry) => entry.game.solo);
    const longest = best(games, (game) => game.minutes);
    const cardTally = tallyCards(people);
    const names = new Set(cards.map((card) => card.name));
    // only those in the card data given, which leaves out unreleased ones
    const topKnown = (list, nameOf) =>
        tally(list, (entry) => names.has(nameOf(entry)) && nameOf(entry)).slice(
            0,
            CommunityTopCount
        );

    return {
        games: games.length,
        players: countPlayers(entries),
        // in all games
        dice: tallyDice(entries),
        ...calendar(games),
        minutes: Math.round(sum(games, (game) => game.minutes)),
        longestGame: longest && { minutes: Math.round(longest.minutes), rounds: longest.round },
        phoenixborn: topKnown(people, ({ me }) => me.phoenixborn),
        cards: {
            played: sum(cardTally, (card) => card.plays),
            top: cardTally.slice(0, CommunityTopCount)
        },
        diceSpent: sum(people, ({ me }) => me.dice),
        meditated: sum(people, ({ me }) => me.meditated),
        attacks: sum(people, ({ me }) => me.attacks),
        phoenixbornAttacks: sum(people, ({ me }) => me.faceAttacks),
        solo: {
            games: solo.length,
            wins: record(solo).wins,
            players: countPlayers(solo),
            minutes: Math.round(sum(solo, ({ game }) => game.minutes)),
            phoenixborn: topKnown(solo, ({ me }) => me.phoenixborn),
            opponents: tally(solo, ({ opponent }) => opponent.name),
            // the Chimeras and Dragonborn
            foes: topKnown(
                solo.filter(({ opponent }) => opponent.name !== DummyUser.BOT_USERNAME),
                ({ opponent }) => opponent.phoenixborn
            )
        }
    };
}

/**
 * Each player's review of some of the games (those against people, or the others), by name, with
 * how it compares with the others'
 * @param {object[]} entries - the players' games, oldest first
 * @param {function} reviewOf - a player's review, from their games: peopleReview or soloReview
 */
function comparedReviews(entries, reviewOf) {
    const everyone = new Map(tallyCards(entries).map(({ name, games }) => [name, games]));
    const gamesOf = (list) =>
        ranks(new Map(tally(list, ({ me }) => me.name).map(({ name, games }) => [name, games])));
    const gameRanks = gamesOf(entries);
    const phoenixbornRanks = new Map(
        [...groupBy(entries, ({ me }) => me.phoenixborn)].map(([name, list]) => [
            name,
            gamesOf(list)
        ])
    );

    const reviews = new Map();
    for (const [name, mine] of groupBy(entries, ({ me }) => me.name)) {
        const review = reviewOf(mine);
        review.cards.signature = signatureCard(
            tallyCards(mine),
            mine.length,
            everyone,
            entries.length
        );
        // among all players by games played, and for each top Phoenixborn among those who played it
        review.gamesRank = gameRanks.get(name);
        review.phoenixborn.top = review.phoenixborn.top.map((phoenixborn) => ({
            ...phoenixborn,
            rank: phoenixbornRanks.get(phoenixborn.name).get(name)
        }));
        reviews.set(name, review);
    }

    return reviews;
}

function groupBy(list, keyOf) {
    const groups = new Map();
    for (const item of list) {
        const key = keyOf(item);
        if (!groups.has(key)) {
            groups.set(key, []);
        }
        groups.get(key).push(item);
    }

    return groups;
}

/**
 * Everyone's year, from its games. A player's has the games against people, and those against the
 * computer as `solo`; a player with none of one kind has zeros and no comparisons for it.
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
    const lives = new Map(
        cards.filter(({ type }) => type === 'Phoenixborn').map(({ name, life }) => [name, life])
    );

    const ofPeople = comparedReviews(
        entries.filter(({ game }) => !game.solo),
        (mine) => peopleReview(mine, lives)
    );
    const ofSolo = comparedReviews(
        entries.filter(({ game }) => game.solo),
        (mine) => soloReview(mine, lives)
    );
    const players = new Map(
        [...new Set(entries.map(({ me }) => me.name))].map((name) => [
            name,
            {
                ...(ofPeople.get(name) || peopleReview([], lives)),
                solo: ofSolo.get(name) || soloReview([], lives)
            }
        ])
    );

    return { players, community: communityReview(sorted, entries, cards) };
}

module.exports = { cardFinder, gameFacts, yearReviews };
