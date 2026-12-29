// The story of a game, turn by turn, worked out from its replay: life, dice, battlefield and
// attacks. No React here, so the client tests can load this module directly.
//
// The idea, the measures and the names of the situations are from Schmendrix's Ashes Game Report
// (https://schmendrix.github.io/Ashes-game-story/), which estimates them from the game's chat.
import { eachReplayState, replaySteps } from './replaySteps.mjs';

const costTotal = (cost) => Object.values(cost || {}).reduce((sum, count) => sum + count, 0);

// What a conjuration is worth in dice, where the cost of the card that makes it doesn't say:
// it makes several, or makes them as an extra, or another conjuration does
const conjurationValues = {
    'blood-puppet': 1,
    'brilliant-thorn': 2,
    'burning-arrow': 1,
    'divinity-mount': 3,
    'eagle-fledgling': 0.5,
    'entangling-arrow': 1,
    eroding: 1,
    'eternity-flame': 2,
    fallen: 1,
    'fire-adaptation': 0.5,
    'floral-tyrant': 3,
    'hand-of-shield': 1,
    'hunters-mark': 0.5,
    'ice-adaptation': 0.5,
    'ice-buff': 0.5,
    'cloud-spirit': 1,
    'luminous-seedling': 2,
    'mist-spirit': 1,
    'moon-moth': 1,
    nurtured: 0.5,
    'oceans-eye': 1,
    'pack-wolf': 0.5,
    'panther-spirit': 0.5,
    'prism-tetra': 0.5,
    'ptera-hatchling': 0.5,
    'raptor-hatchling': 0.5,
    'reborn-chimera': 3,
    'rubble-spirit': 1,
    'salamander-monk-spirit': 0.5,
    'shining-hydra-head': 0.5,
    'sleeping-widow': 1,
    snaptrap: 2,
    'sun-scarab': 1,
    'whistling-arrow': 1
};

// Units played onto an opponent's battlefield to be in the way there
const burdens = ['blood-puppet', 'weeping-spirit'];

const conjuredTypes = ['Conjuration', 'Conjured Alteration Spell'];

/**
 * What each card is worth in dice, by its id: what it costs to play or, for a conjuration, what
 * it costs to make one.
 * @param {Object} cards - the card data, by stub
 */
export function cardValues(cards) {
    const values = {};
    for (const card of Object.values(cards)) {
        const cost = costTotal(card.magicCost);
        if (!conjuredTypes.includes(card.type)) {
            values[card.stub] = cost;
        }

        // a ready spell or Phoenixborn makes them with its ability, an action by being played
        const making = ['Ready Spell', 'Phoenixborn'].includes(card.type)
            ? costTotal(card.effectMagicCost)
            : cost;
        for (const { stub } of card.conjurations || []) {
            if (making && !(values[stub] <= making)) {
                values[stub] = making;
            }
        }
    }

    return { ...values, ...conjurationValues };
}

/** A game message as plain text, without the action and dice icons' markers. */
export function messageText(message) {
    if (message === null || message === undefined) {
        return '';
    }

    if (Array.isArray(message)) {
        return message.map(messageText).join('');
    }

    if (typeof message !== 'object') {
        return String(message);
    }

    if (message.alert) {
        return messageText(message.alert.message);
    }

    if (message.message !== undefined) {
        return messageText(message.message);
    }

    return message.argType === 'actions' ? '' : message.name || '';
}

// The cards named in a game message, each with its id and index as in the game state
function cardsIn(message) {
    if (Array.isArray(message)) {
        return message.flatMap(cardsIn);
    }

    if (!message || typeof message !== 'object') {
        return [];
    }

    return message.argType === 'card' ? [message] : cardsIn(message.message);
}

// tells a card in a message from others of its name; its index changes when it leaves play
const cardKey = ({ id, index }) => `${id}#${index}`;

// the cards that can take damage in the fights of an attack: each attacker, and whoever guards
// or blocks it or else its target
function fightersIn(attack, players) {
    const keys = new Map(
        players
            .flatMap((p) => [p.phoenixborn, ...(p.cardPiles?.cardsInPlay || [])])
            .map((card) => [card.uuid, cardKey(card)])
    );
    return new Set(
        (attack?.battles || []).flatMap(({ attacker, guard, target }) => [
            keys.get(attacker),
            keys.get(guard || target)
        ])
    );
}

/**
 * Reads the damage in the log during an attack, to tell what the fights did from what spells and
 * abilities did meanwhile. A fight's damage has no source in the log, while a card's effect is
 * announced first ("ann uses Bear to deal 1 damage to Knight").
 */
class FightLog {
    constructor() {
        this.end();
    }

    // the attack is over
    end() {
        this.lastHits = new Map(); // whether each card's last damage was from a fight, by key
        this.nextFight();
    }

    nextFight() {
        this.fought = new Set(); // a fight damages each card in it once
        this.announced = null;
    }

    /**
     * @param {Object[]} messages - the step's new messages
     * @param {Set<string>} fighters - the cards in the fights, empty before they begin
     * @returns {Object} the damage from fights and from effects, by card key
     */
    read(messages, fighters) {
        const damage = { fights: {}, effects: {} };
        for (const { message } of messages) {
            const text = messageText(message);
            if (text.startsWith('> Resolving attack')) {
                this.nextFight();
            } else if (/\bdeal\w*\b.*\bdamage\b/.test(text) && message[0]?.argType !== 'player') {
                // the targets come after the card with the effect, if they are named
                this.announced = { targets: cardsIn(message).slice(1).map(cardKey), hit: [] };
            }

            const amount = Number(text.match(/ receives (\d+) damage$/)?.[1]);
            const [card] = cardsIn(message);
            if (!amount || !card) {
                continue;
            }

            const key = cardKey(card);
            const { targets, hit } = this.announced || {};
            const isEffect =
                targets && !hit.includes(key) && (!targets.length || targets.includes(key));
            const isFight = !isEffect && fighters.has(key) && !this.fought.has(key);
            if (isFight) {
                this.fought.add(key);
            } else {
                hit?.push(key);
            }
            const from = isFight ? damage.fights : damage.effects;
            from[key] = (from[key] || 0) + amount;
            this.lastHits.set(key, isFight);
        }

        return damage;
    }
}

const lifeOf = ({ phoenixborn: pb }) =>
    Math.max(0, (pb.life || 0) - (pb.damage || 0) - (pb.drowningLevel || 0));

// a player's units, by uuid, with what each and its alterations are worth
function unitsOf(player, values) {
    const units = new Map();
    for (const unit of player.cardPiles?.cardsInPlay || []) {
        const value = values[unit.id] || 0;
        // an alteration the opponent played on the unit is against it
        const alterations = (unit.upgrades || []).reduce(
            (sum, card) => sum + (values[card.id] || 0) * (card.controlled ? -1 : 1),
            0
        );
        units.set(unit.uuid, {
            key: cardKey(unit),
            name: unit.name,
            value: unit.controlled && burdens.includes(unit.id) ? -value : value,
            alterations
        });
    }

    return units;
}

const boardValue = (units) =>
    [...units.values()].reduce((sum, unit) => sum + unit.value + unit.alterations, 0);

const pair = (make) => [make(), make()];

/** How far behind on life a player ahead on resources has to be for it to be compensation. */
const compensationLife = 6;

/** The change in total advantage that marks a turn as a swing. */
export const swingSize = 2;

/**
 * Who stands better after a turn, and how. The leader is a player's index, or null.
 * @param {{ life: number[], diceAdvantage: number, boardAdvantage: number }} turn - advantages
 *   are positive for the first player
 */
export function situationOf({ life, diceAdvantage: dice, boardAdvantage: board }) {
    const lifeAdvantage = life[0] - life[1];
    const ahead = (advantage) => (advantage > 0 ? 0 : 1);

    if (!dice && !board) {
        return lifeAdvantage
            ? { label: 'Comfortable parity', leader: ahead(lifeAdvantage) }
            : { label: 'Parity', leader: null };
    }

    if (dice && board && ahead(dice) !== ahead(board)) {
        return { label: 'Split', leader: null };
    }

    const leader = ahead(dice || board);
    const label =
        dice && board
            ? 'Dominant position'
            : board
              ? 'Committed advantage'
              : 'Unrealized advantage';
    const compensated = (leader ? -lifeAdvantage : lifeAdvantage) <= -compensationLife;
    return { label, leader, compensated };
}

/**
 * The report of a game, or null if its replay isn't of a game between two decks (a Chimera has
 * no dice to compare) or has no turns.
 * @param {Object} replay - in either format, see replaySteps.mjs
 * @param {Object} cards - the card data, by stub
 */
export function gameReport(replay, cards) {
    const values = cardValues(cards);
    const turns = [];
    const totals = pair(() => ({
        damage: 0,
        attackDamage: 0,
        healing: 0,
        fatigue: 0,
        attacks: 0,
        attackers: 0,
        played: 0,
        lostToAttacks: 0,
        lostToEffects: 0,
        carried: 0
    }));
    let names;
    let phoenixborn;
    let startLife;
    let before; // the players at the step before
    let fighting = false; // defenders are declared, so the fights have begun
    const fightLog = new FightLog();
    let current; // the turn being played
    let round = 0;
    let seenMessages = 0;
    let last;
    let conceded = false;
    let unsupported = false;

    const startTurn = (turn) => {
        current = {
            round,
            turn,
            label: turn ? `R${round}.${turn}` : `R${round} start`,
            life: before?.life.slice(),
            dice: before?.dice.slice(),
            board: before?.board.slice(),
            attacks: [],
            damage: [0, 0],
            healing: [0, 0],
            log: []
        };
        turns.push(current);
    };

    const readMessages = (messages) => {
        const fatigue = {};
        for (; seenMessages < messages.length; seenMessages++) {
            const { message } = messages[seenMessages];
            const text = messageText(message)
                .replace(/^[\s:]+/, '')
                .trim();
            if (message?.alert?.type === 'startofround') {
                round = Number(text.match(/\d+/)?.[0]) || round + 1;
                startTurn(0);
                continue;
            }

            if (message?.alert?.type === 'startofturn') {
                // the two players' turns with the same number are shown as one
                const turn = Number(text.match(/\d+/)?.[0]) || 1;
                if (current && current.turn !== turn) {
                    startTurn(turn);
                }
            }

            const tired = text.match(/^(.+) receives (\d+) fatigue damage/);
            if (tired) {
                fatigue[tired[1]] = (fatigue[tired[1]] || 0) + Number(tired[2]);
            }

            conceded = conceded || (!!message?.alert && / concedes$/.test(text));
            if (text) {
                current?.log.push(text);
            }
        }

        return fatigue;
    };

    const readPlayers = (state, tag, turn, fatigue, messages) => {
        const players = names.map((name) => state.players[name]);
        // as they were before the step, which may have removed some
        const hits = fightLog.read(messages, fighting ? before.fighters : new Set());
        const units = players.map((player) => unitsOf(player, values));
        const now = {
            life: players.map(lifeOf),
            dice: players.map((p) => (p.dice || []).filter((die) => !die.exhausted).length),
            board: units.map(boardValue),
            units,
            fighters: fightersIn(state.attack, players)
        };

        if (before) {
            names.forEach((name, i) => {
                const lost = before.life[i] - now.life[i];
                if (lost > 0) {
                    turn.damage[1 - i] += lost;
                    totals[1 - i].damage += lost;
                    const key = cardKey(players[i].phoenixborn);
                    const fought = hits.fights[key] || 0;
                    totals[1 - i].attackDamage +=
                        fought && !hits.effects[key] ? lost : Math.min(lost, fought);
                    totals[i].fatigue += Math.min(lost, fatigue[phoenixborn[i]] || 0);
                } else if (lost < 0) {
                    turn.healing[i] -= lost;
                    totals[i].healing -= lost;
                }

                // a unit that changed sides was neither played nor lost
                for (const [uuid, unit] of units[i]) {
                    const was = before.units[0].get(uuid) || before.units[1].get(uuid);
                    totals[i].played += was
                        ? Math.max(0, unit.alterations - was.alterations)
                        : Math.max(0, unit.value) + Math.max(0, unit.alterations);
                }
                for (const [uuid, unit] of before.units[i]) {
                    if (!units[0].has(uuid) && !units[1].has(uuid)) {
                        const value = Math.max(0, unit.value + unit.alterations);
                        totals[i][
                            fightLog.lastHits.get(unit.key) ? 'lostToAttacks' : 'lostToEffects'
                        ] += value;
                    }
                }
            });
        }

        if (tag === 'attackers-declared' && state.attack) {
            const attacker = players[1].activePlayer ? 1 : 0;
            const attackers = (state.attack.battles || []).map(
                (battle) => units[attacker].get(battle.attacker)?.name || 'a unit'
            );
            turn.attacks.push({ player: attacker, units: attackers });
            totals[attacker].attacks++;
            totals[attacker].attackers += attackers.length;
        }

        if (tag === 'defenders-declared') {
            fighting = true;
        }
        if (tag === 'battle-resolved') {
            fightLog.nextFight();
        }
        if (!state.attack) {
            fighting = false;
            fightLog.end();
        }

        turn.life = now.life;
        // the recovery phase readies dice, which would hide what the last turn left
        if (!turn.turn || !turn.dice || state.currentPhase === 'playerturns') {
            turn.dice = now.dice;
            turn.board = now.board;
        }
        before = now;
    };

    eachReplayState(replaySteps(replay) || [], (state, tag) => {
        if (unsupported) {
            return;
        }

        const players = Object.values(state?.players || {});
        if (state?.isChimera || state?.isDragonborn || players.length > 2) {
            unsupported = true;
            return;
        }

        const ready =
            state?.round > 0 && players.length === 2 && players.every((p) => p.phoenixborn);
        if (!ready) {
            return;
        }

        if (!names) {
            // the player who goes first in the game is always the first
            const first = players.findIndex((p) => p.activePlayer);
            const order = first === 1 ? [players[1], players[0]] : players;
            names = order.map((p) => p.name);
            phoenixborn = order.map((p) => p.phoenixborn.name);
            startLife = order.map(lifeOf);
        }

        const previous = current;
        const messages = (state.messages || []).slice(seenMessages);
        const fatigue = readMessages(state.messages || []);
        if (!current) {
            return;
        }

        // this step is what the turn before left, and the message of the new turn is in it
        const turn = tag === 'begin-turn' && previous?.turn ? previous : current;
        if (tag === 'prepare' && round > 1 && previous !== current && before) {
            names.forEach((name, i) => {
                totals[i].carried += boardValue(unitsOf(state.players[name], values));
            });
        }
        readPlayers(state, tag, turn, fatigue, messages);
        last = state;
    });

    if (unsupported || !last) {
        return null;
    }

    // the start of a round is shown only if a Phoenixborn's life changed in it, as from fatigue
    const shown = turns.filter(
        (turn) =>
            turn.life && turn.dice && (turn.turn || [...turn.damage, ...turn.healing].some(Boolean))
    );
    if (shown.length === 0) {
        return null;
    }

    shown.forEach((turn, i) => {
        turn.diceAdvantage = turn.dice[0] - turn.dice[1];
        turn.boardAdvantage = turn.board[0] - turn.board[1];
        turn.advantage = turn.diceAdvantage + turn.boardAdvantage;
        turn.situation = situationOf(turn);
        turn.swing = i ? turn.advantage - shown[i - 1].advantage : 0;
        turn.isSwing = Math.abs(turn.swing) >= swingSize;
    });

    const players = names.map((name, i) => {
        const { totalDiceSpend, totalCardsPlayed, medCount } = last.players[name];
        return {
            name,
            phoenixborn: phoenixborn[i],
            startLife: startLife[i],
            finalLife: before.life[i],
            ...totals[i],
            damageInControl: shown.reduce(
                (sum, turn) => sum + (turn.situation.leader === i ? turn.damage[i] : 0),
                0
            ),
            turnsInControl: shown.filter((turn) => turn.situation.leader === i).length,
            diceSpent: totalDiceSpend || 0,
            cardsPlayed: totalCardsPlayed || 0,
            meditated: medCount || 0
        };
    });

    const winner = names.indexOf(last.winner);
    const end = shown[shown.length - 1];
    return {
        players,
        turns: shown,
        result: winner < 0 ? null : { winner, round: end.round, turn: end.turn, conceded }
    };
}
