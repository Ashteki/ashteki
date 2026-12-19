/**
 * Saves examples of the game state a player's client receives, for people designing a new game
 * board (see docs/client-game-state/README.md). Plays scripted situations between two human players,
 * as the card tests do, and saves one player's view at each step: the object the game node sends
 * that player over the socket (GameStateWriter.getState), with the opponent's hand and deck
 * hidden as in a real game.
 *
 *   node server/scripts/uiSnapshots.js [--out docs/client-game-state/snapshots]
 *
 * It also writes deltas.json: the first state of a turn and the deltas that followed it, as a
 * client that connects with deltas=1 receives them (StateDiffer). Card and die uuids are random,
 * so each run gives new ones.
 */
const fs = require('fs');
const path = require('path');

const GameStateWriter = require('../gamenode/GameStateWriter');
const StateDiffer = require('../gamenode/StateDiffer');

// The test helpers build games from card stubs. GameFlowWrapper makes its router with
// jasmine.createSpyObj, the one piece of Jasmine it uses, so stand in for it.
global.jasmine = global.jasmine || {
    createSpyObj: (name, methods) =>
        Object.fromEntries(
            methods.map((method) => {
                let fake = () => undefined;
                const spy = (...args) => fake(...args);
                spy.and = { callFake: (f) => (fake = f) };
                return [method, spy];
            })
        )
};
const DeckBuilder = require('../../test/helpers/deckbuilder');
const GameFlowWrapper = require('../../test/helpers/gameflowwrapper');
const deckBuilder = new DeckBuilder();

function parseArgs(argv) {
    const args = { out: 'docs/client-game-state/snapshots' };
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--out') {
            args.out = argv[++i];
        }
    }

    return args;
}

/**
 * A game set up as the card tests' setupTest does (test/helpers/integrationhelper.js).
 */
function setup(options) {
    const cards = Object.fromEntries(deckBuilder.cards.map((card) => [card.id, card]));
    const flow = new GameFlowWrapper(cards, options);
    const { player1, player2 } = flow;
    player1.selectDeck(deckBuilder.customDeck(options.player1));
    player2.selectDeck(deckBuilder.customDeck(options.player2));
    for (const p of [player1, player2]) {
        Object.assign(p.player.optionSettings, {
            bluffTimer: 0,
            alertTimer: 0,
            alwaysGroupTactics: false,
            dontIceTrapOwnUnits: false
        });
    }

    flow.startGame();
    for (const [p, o] of [
        [player1, options.player1],
        [player2, options.player2]
    ]) {
        p.actions = { main: true, side: true };
        p.hand = [];
        p.inPlay = o.inPlay;
        p.spellboard = o.spellboard;
        p.dicepool = o.dicepool;
        p.hand = o.hand;
        p.discard = o.discard;
        p.archives = o.archives;
    }

    flow.game.checkGameState(true);
    return flow;
}

function card(player, name) {
    return player.findCardByName(name);
}

function main() {
    const args = parseArgs(process.argv.slice(2));
    fs.mkdirSync(args.out, { recursive: true });

    let n = 0;
    let game;
    const snap = (name, viewer, description, steps) => {
        n++;
        const file = `${String(n).padStart(2, '0')}-${name}.json`;
        const state = JSON.parse(JSON.stringify(new GameStateWriter(game).getState(viewer)));
        const out = { description, viewer, steps, state };
        fs.writeFileSync(path.join(args.out, file), JSON.stringify(out, null, 2) + '\n');
        const prompt = state.players[viewer];
        console.log(`${file}: [${prompt.promptTitle}] ${prompt.menuTitle}`);
    };

    // 1. Setup: the first prompt of a game, before the players start it
    {
        const cards = Object.fromEntries(deckBuilder.cards.map((card) => [card.id, card]));
        const options = {
            player1: {
                phoenixborn: 'aradel-summergaard',
                deck: [
                    'hammer-knight',
                    'flute-mage',
                    'anchornaut',
                    'blood-archer',
                    'anguish',
                    'molten-gold',
                    'angelic-rescue',
                    'summon-butterfly-monk',
                    'root-armor',
                    'one-hundred-blades'
                ],
                archives: ['butterfly-monk', 'butterfly-monk']
            },
            player2: {
                phoenixborn: 'coal-roarkwin',
                deck: [
                    'iron-worker',
                    'frost-fang',
                    'anchornaut',
                    'cover',
                    'summon-iron-rhino',
                    'molten-gold'
                ],
                archives: ['iron-rhino']
            }
        };
        const flow = new GameFlowWrapper(cards, options);
        flow.player1.selectDeck(deckBuilder.customDeck(options.player1));
        flow.player2.selectDeck(deckBuilder.customDeck(options.player2));
        game = flow.game;
        game.initialise();
        game.gameFirstPlayer = flow.player1.player;
        snap('setup', 'player1', 'The setup phase, before the players start the game', []);
    }

    // 2. A board in the middle of a game, and what each step of a turn shows
    const flow = setup({
        player1: {
            phoenixborn: 'aradel-summergaard',
            inPlay: ['hammer-knight', 'flute-mage', 'butterfly-monk'],
            spellboard: ['summon-butterfly-monk', 'summon-butterfly-monk'],
            archives: ['butterfly-monk', 'butterfly-monk'],
            hand: ['anguish', 'molten-gold', 'angelic-rescue', 'blood-archer'],
            discard: ['one-hundred-blades'],
            dicepool: [
                'ceremonial',
                'ceremonial',
                'natural',
                'natural',
                'natural',
                'charm',
                'charm',
                'divine',
                'divine',
                'illusion'
            ]
        },
        player2: {
            phoenixborn: 'coal-roarkwin',
            inPlay: ['iron-worker', 'frost-fang', 'anchornaut'],
            spellboard: ['summon-iron-rhino'],
            archives: ['iron-rhino'],
            hand: ['root-armor', 'cover', 'one-hundred-blades', 'iron-worker'],
            dicepool: [
                'natural',
                'natural',
                'natural',
                'natural',
                'ceremonial',
                'ceremonial',
                'charm',
                'charm',
                'sympathy',
                'time'
            ]
        }
    });
    game = flow.game;
    const { player1, player2 } = flow;
    const aradel = card(player1, 'Aradel Summergaard');
    const coal = card(player2, 'Coal Roarkwin');
    const hammerKnight = card(player1, 'Hammer Knight');
    const frostFang = card(player2, 'Frost Fang');
    const ironWorker = card(player2, 'Iron Worker');

    // the marks of a game in its third round
    game.round = 3;
    aradel.tokens.damage = 3;
    coal.tokens.damage = 5;
    hammerKnight.tokens.damage = 1;
    card(player1, 'Flute Mage').tokens.exhaustion = 1;
    card(player2, 'Anchornaut').tokens.exhaustion = 1;
    player2.attachUpgrade(card(player2, 'Root Armor'), frostFang);
    player1.dicepool[2].level = 'class';
    player1.dicepool[5].level = 'basic';
    player1.dicepool[9].exhaust();
    player2.dicepool[0].level = 'basic';
    player2.dicepool[4].level = 'class';
    player2.dicepool[6].exhaust();
    game.checkGameState(true);

    // the deltas player1's client receives over this turn
    const differ = new StateDiffer();
    const deltas = { note: '', patches: [] };
    const record = (step) => {
        const next = differ.next(game.id, new GameStateWriter(game).getState('player1'));
        if (next && next.full) {
            deltas.full = next.full;
            deltas.seq = next.seq;
        } else if (next) {
            deltas.patches.push({ after: step, seq: next.seq, delta: next.delta });
        }
    };

    record('start');
    snap(
        'main-turn',
        'player1',
        "player1's turn, in round 3: play a card, use an ability, attack, meditate or end the turn",
        []
    );
    snap(
        'opponent-turn',
        'player2',
        "The same moment from player2's side: waiting for the opponent",
        []
    );

    const anguish = card(player1, 'Anguish');
    player1.clickCard(anguish);
    record('click Anguish');
    snap('card-menu', 'player1', 'player1 clicked a card in hand: what to do with it', [
        'click Anguish'
    ]);

    player1.clickPrompt('Play this action');
    record("click 'Play this action'");
    snap('pay-dice', 'player1', "Paying a card's dice cost: the dice chosen so far are selected", [
        'click Anguish',
        "click 'Play this action'"
    ]);

    player1.clickDie(3);
    player1.clickDie(4);
    record('click two dice');
    snap('pay-dice-chosen', 'player1', 'The cost covered: Done is offered', [
        'click Anguish',
        "click 'Play this action'",
        'click dice 3 and 4'
    ]);

    player1.clickPrompt('Done');
    record("click 'Done'");
    snap(
        'choose-target',
        'player1',
        'Choosing a target: the cards that can be chosen are selectable',
        ['...', "click 'Done'"]
    );

    player1.clickCard(coal);
    record('click Coal Roarkwin');
    snap('opponent-choice', 'player2', "Anguish has player2 choose: player2's view", [
        '...',
        'player1 targets Coal Roarkwin'
    ]);
    snap('waiting-for-opponent', 'player1', 'Meanwhile player1 waits for player2', [
        '...',
        'player1 targets Coal Roarkwin'
    ]);

    player2.clickPrompt('Take 2 wounds');
    record('player2 takes 2 wounds');
    deltas.note =
        "player1's view: the full state at the start of the turn, then each delta the game node " +
        'sent after a step (jsondiffpatch format; arrays of cards and dice are matched by uuid)';
    fs.writeFileSync(path.join(args.out, 'deltas.json'), JSON.stringify(deltas, null, 2) + '\n');
    console.log(`deltas.json: ${deltas.patches.length} deltas`);

    const show = (p) =>
        console.log(
            `  ${p.name}: ${JSON.stringify(p.currentPrompt().menuTitle)} [${p
                .currentPrompt()
                .buttons.map((b) => b.text)
                .join(', ')}]`
        );
    snap(
        'choose-opponent-dice',
        'player1',
        "Choosing dice of the opponent's: Anguish lowers two of player2's dice",
        ['...', 'player2 takes 2 wounds']
    );
    player1.clickOpponentDie(1);
    player1.clickOpponentDie(2);
    snap('choose-opponent-dice-chosen', 'player1', 'Two dice chosen', [
        '...',
        "click two of player2's dice"
    ]);
    if (player1.currentPrompt().buttons.some((b) => b.text === 'Done')) {
        player1.clickPrompt('Done');
    }

    // the rest of Anguish: player2 takes wounds whenever it is asked
    for (let i = 0; i < 10 && !player1.hasDefaultPrompt(); i++) {
        const p2Buttons = player2.currentPrompt().buttons.map((b) => b.text);
        if (p2Buttons.some((b) => /wounds/i.test(b))) {
            player2.clickPrompt(p2Buttons.find((b) => /wounds/i.test(b)));
        } else if (/dice/.test(player1.currentPrompt().menuTitle)) {
            player1.clickOpponentDie(3);
            player1.clickOpponentDie(4);
            if (player1.currentPrompt().buttons.some((b) => b.text === 'Done')) {
                player1.clickPrompt('Done');
            }
        } else {
            show(player1);
            show(player2);
            break;
        }
    }

    player1.endTurn();
    snap('opponent-turn-waiting', 'player1', "player2's turn: player1 waits (and may react)", [
        'player1 ends the turn'
    ]);

    // player2 attacks player1's phoenixborn
    player2.clickPrompt('Attack');
    snap('attack-target', 'player2', 'player2 attacks: choose the phoenixborn or unit to attack', [
        "player2 clicks 'Attack'"
    ]);
    player2.clickCard(aradel);
    player2.clickCard(ironWorker);
    player2.clickCard(frostFang);
    snap('attack-attackers', 'player2', 'Choosing the attackers', [
        '...',
        'click Aradel',
        'click Iron Worker and Frost Fang'
    ]);
    player2.clickPrompt('Done');
    snap(
        'choose-blockers',
        'player1',
        'player1 is attacked: choose blockers (a blocker, then the attacker it blocks)',
        ['...', "player2 clicks 'Done'"]
    );
    player1.clickCard(hammerKnight);
    snap('choose-blockers-blocker', 'player1', 'A blocker chosen: now the attacker it blocks', [
        '...',
        'click Hammer Knight'
    ]);
    player1.clickCard(ironWorker);
    snap('choose-blockers-done', 'player1', 'One block set', ['...', 'click Iron Worker']);
    player1.clickPrompt('Done');
    snap(
        'choose-fight',
        'player2',
        'The blocks are set: the attacker chooses the order the fights resolve in',
        ['...', "player1 clicks 'Done'"]
    );
    for (const attacker of [ironWorker, frostFang]) {
        if (player2.currentPrompt().menuTitle === 'Choose a fight to resolve') {
            player2.clickCard(attacker);
        }
    }

    let guard = 0;
    while (!player2.hasDefaultPrompt() && guard++ < 10) {
        if (player2.currentPrompt().buttons.length) {
            show(player2);
            player2.clickPromptButton(0);
        } else if (player1.currentPrompt().buttons.length) {
            show(player1);
            player1.clickPromptButton(0);
        } else {
            show(player1);
            show(player2);
            break;
        }
    }

    // player2 uses Coal's Slash on Hammer Knight: player1 may react with Angelic Rescue
    player2.clickCard(coal);
    player2.clickPrompt('Slash');
    snap('ability-cost-card', 'player2', "Paying a cost by choosing a card: Slash's discard", [
        'click Coal Roarkwin',
        "click 'Slash'"
    ]);
    player2.clickCard(
        card(player2, 'Iron Worker').location === 'hand'
            ? card(player2, 'Iron Worker')
            : card(player2, 'Cover')
    );
    snap('ability-target', 'player2', 'Slash: choosing the unit to damage', [
        '...',
        'click a card to discard'
    ]);
    let p2Prompt = player2.currentPrompt();
    if (p2Prompt.buttons.some((b) => b.text === 'player1')) {
        player2.clickPrompt('player1');
    }

    player2.clickCard(card(player1, 'Flute Mage'));
    snap(
        'reaction',
        'player1',
        'A unit of player1 was dealt damage: player1 may play Angelic Rescue, or pass',
        ['...', 'player2 deals 1 damage to Flute Mage']
    );
    p2Prompt = player2.currentPrompt();
    snap('reaction-waiting', 'player2', 'player2 waits while player1 decides on a reaction', [
        '...'
    ]);
    player1.clickPrompt('None');

    player2.endTurn();

    // player1's turn: meditate
    player1.clickPrompt('Meditate');
    snap(
        'meditate',
        'player1',
        'Meditating: choose cards to discard (hand, spellboard or the top of the deck)',
        ["click 'Meditate'"]
    );
    player1.clickCard(card(player1, 'Molten Gold'));
    snap('meditate-die', 'player1', 'A card chosen: choose a die to set to any face', [
        '...',
        'click Molten Gold in hand'
    ]);
    player1.clickDie(5);
    snap('meditate-confirm', 'player1', 'Choose the die face', ['...', 'click die 5']);
    let medGuard = 0;
    while (!player1.hasDefaultPrompt() && medGuard++ < 5) {
        const buttons = player1.currentPrompt().buttons.map((b) => b.text);
        if (buttons.includes('Confirm')) {
            player1.clickPrompt('Confirm');
        } else if (buttons.includes('Stop meditating')) {
            player1.clickPrompt('Stop meditating');
        } else if (buttons.length) {
            player1.clickPromptButton(0);
        } else {
            break;
        }
    }

    // both players pass their main actions: the round ends
    player1.endTurn();
    if (player2.currentPrompt().menuTitle === 'Choose a card to play or use') {
        player2.endTurn();
    }

    snap(
        'recovery-keep-dice',
        'player1',
        'The end of the round: choose dice to keep (power dice are chosen at first)',
        ['both players end their turns, passing their main actions']
    );

    // 3. The end of a game
    {
        const end = setup({
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['hammer-knight'],
                dicepool: ['natural', 'natural', 'charm', 'charm']
            },
            player2: {
                phoenixborn: 'coal-roarkwin',
                inPlay: [],
                dicepool: ['natural', 'natural', 'charm', 'charm']
            }
        });
        game = end.game;
        const coal2 = card(end.player2, 'Coal Roarkwin');
        coal2.tokens.damage = coal2.life - 1;
        end.player1.clickPrompt('Attack');
        end.player1.clickCard(coal2);
        end.player1.clickCard(card(end.player1, 'Hammer Knight'));
        end.player1.clickPrompt('Done');
        if (end.player2.currentPrompt().buttons.some((b) => b.text === 'Done')) {
            end.player2.clickPrompt('Done');
        }

        snap('game-won', 'player1', 'player1 has won: the game is over', [
            'player1 attacks Coal Roarkwin, who has 1 life left'
        ]);
    }
}

main();
