/**
 * How much of what the bot considers its action scorer (BotActionScorer) can read: each time it
 * scores a card's action or reaction, the outcome, and the parts it could not read. Off unless a
 * script starts it (botGames.js --coverage); the games run one after another in one process, so
 * one recorder at a time is enough.
 *
 * Outcomes, from worst to best:
 *   unread  nothing in the ability was read: the action scores a flat UnknownScore
 *   partly  some of it was read and some not (UnknownScore added), or a 'then' step was left
 *           out
 *   flat    all of it was read, but an effect the model has no number for (a lasting effect, an
 *           alteration with no printed stat change) added a flat bonus
 *   read    all of it was read into the board model
 */

const Outcomes = ['unread', 'partly', 'flat', 'read'];

let active = null;

class BotCoverage {
    constructor() {
        // by card name and kind of action
        this.entries = new Map();
    }

    static start() {
        active = new BotCoverage();
        return active;
    }

    static stop() {
        const coverage = active;
        active = null;
        return coverage;
    }

    static isActive() {
        return active !== null;
    }

    /**
     * @param {Object} scored
     * @param {Object} [scored.card] - the card whose action was scored
     * @param {string} scored.kind - ally, ready spell, ability or reaction
     * @param {string} scored.outcome - one of Outcomes
     * @param {string[]} [scored.gaps] - what was not read, or read as a flat amount
     */
    static record(scored) {
        if (active) {
            active.add(scored);
        }
    }

    add({ card, kind, outcome, gaps = [] }) {
        const name = (card && card.name) || 'no card';
        const key = `${name}|${kind}`;
        const entry = this.entries.get(key) || {
            card: name,
            id: card && card.id,
            kind,
            scored: 0,
            outcomes: Object.fromEntries(Outcomes.map((o) => [o, 0])),
            gaps: {}
        };
        entry.scored++;
        entry.outcomes[outcome]++;
        for (const gap of new Set(gaps)) {
            entry.gaps[gap] = (entry.gaps[gap] || 0) + 1;
        }

        this.entries.set(key, entry);
    }

    /**
     * Each card and kind's tally, the worst read first, with its usual outcome (the worst
     * outcome in at least half its scorings).
     * @param {string[]} [deckCardIds] - the cards in the decks played, to list those never scored
     */
    summary(deckCardIds = []) {
        const cards = [...this.entries.values()].map((entry) => ({
            ...entry,
            usual: usualOutcome(entry)
        }));
        cards.sort(
            (a, b) =>
                Outcomes.indexOf(a.usual) - Outcomes.indexOf(b.usual) ||
                b.scored - a.scored ||
                a.card.localeCompare(b.card)
        );

        const byUsual = Object.fromEntries(Outcomes.map((o) => [o, 0]));
        // by kind of action: allies and ready spells are scored by fixed rules, so always read
        const byKind = {};
        const scorings = Object.fromEntries(Outcomes.map((o) => [o, 0]));
        const gapCards = {};
        const gapScorings = {};
        for (const entry of cards) {
            byUsual[entry.usual]++;
            byKind[entry.kind] =
                byKind[entry.kind] || Object.fromEntries(Outcomes.map((o) => [o, 0]));
            byKind[entry.kind][entry.usual]++;
            for (const outcome of Outcomes) {
                scorings[outcome] += entry.outcomes[outcome];
            }

            for (const [gap, count] of Object.entries(entry.gaps)) {
                gapCards[gap] = (gapCards[gap] || 0) + 1;
                gapScorings[gap] = (gapScorings[gap] || 0) + count;
            }
        }

        const scoredIds = new Set(cards.map((c) => c.id));
        const neverScored = [...new Set(deckCardIds)].filter((id) => !scoredIds.has(id)).sort();
        const gaps = Object.keys(gapCards)
            .map((gap) => ({ gap, cards: gapCards[gap], scorings: gapScorings[gap] }))
            .sort((a, b) => b.cards - a.cards || b.scorings - a.scorings);

        return { byUsual, byKind, scorings, gaps, cards, neverScored };
    }
}

// the worst outcome that at least half the card's scorings reach
function usualOutcome(entry) {
    let count = 0;
    for (const outcome of Outcomes) {
        count += entry.outcomes[outcome];
        if (count * 2 >= entry.scored) {
            return outcome;
        }
    }

    return 'read';
}

BotCoverage.Outcomes = Outcomes;

module.exports = BotCoverage;
