# Implementing a card

How to add an Ashes card to the game, or fix one. The best reference is a card that already does something similar: find one in `server/game/cards/` and copy its pattern. This guide goes through one card and its test, then lists what the other kinds of ability look like.

To set up the project, see the [README](../README.md#development).

## An example: Molten Gold

Molten Gold is an action spell: "Place 3 wound tokens on a target unit an opponent controls."

### 1. The card's data

Each card has an entry in a file in `data/cards/`; most are in `all-cards.json`:

```json
{
    "name": "Molten Gold",
    "stub": "molten-gold",
    "type": "Action Spell",
    "release": { "name": "Master Set", "stub": "master-set" },
    "placement": "Discard",
    "cost": ["[[main]]", "2 [[natural:class]]"],
    "dice": ["natural"],
    "magicCost": { "natural:class": 2 },
    "text": "Place 3 wound tokens on a target unit an opponent controls."
}
```

The `stub` identifies the card everywhere else. The game takes what it costs to play from `cost`, so the code only gives the costs of abilities. `magicCost` is the same dice for the deck editor's figures, and a test checks that the two agree. A card that isn't released yet goes in a file of its own with a `releaseDate`, which hides it until then.

### 2. The card's code

`server/game/cards/Ashes-Core/MoltenGold.js`:

```javascript
const Card = require('../../Card.js');
const { BattlefieldTypes } = require('../../../constants.js');

class MoltenGold extends Card {
    setupCardAbilities(ability) {
        this.play({
            title: 'Molten Gold',
            target: {
                activePromptTitle: 'Choose a unit to receive 3 wounds',
                controller: 'opponent',
                cardType: BattlefieldTypes,
                gameAction: ability.actions.addDamageToken({ amount: 3 })
            }
        });
    }
}

MoltenGold.id = 'molten-gold';

module.exports = MoltenGold;
```

- There is one card to a file, named after it, in the folder of its set. The files are found by themselves: there is no list to add it to.
- `id` must be the same as the data's `stub`.
- `setupCardAbilities` declares what the card does, when the game is created. `ability` has the `actions`, `costs`, `effects` and `limit` to build it from.
- `BattlefieldTypes` is every type of unit. Use the values in `server/constants.js`, not strings of your own.

### 3. The card's test

`test/server/cards/MoltenGold.spec.js`. Every card or engine change needs a test.

```javascript
describe('Molten Gold Action Spell', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['mist-spirit'],
                dicepool: ['natural', 'natural', 'illusion', 'charm'],
                hand: ['molten-gold']
            },
            player2: {
                phoenixborn: 'coal-roarkwin',
                inPlay: ['anchornaut', 'iron-worker']
            }
        });
    });

    it('places wounds on a unit the opponent controls', function () {
        this.player1.play(this.moltenGold);
        expect(this.player1).not.toBeAbleToSelect(this.coalRoarkwin);
        expect(this.player1).not.toBeAbleToSelect(this.mistSpirit);
        this.player1.clickCard(this.ironWorker);

        expect(this.ironWorker.location).toBe('discard');
        expect(this.player1).toHaveDefaultPrompt();
    });
});
```

`setupTest` builds a game with player1 to act, and makes each card a property named after it (`this.moltenGold`). `this.player1` and `this.player2` click for the players: `clickCard`, `clickDie`, `clickPrompt`, `clickDone`, `play`, `clickAttack`, `endTurn` and more, in `test/helpers/playerinteractionwrapper.js`. The extra checks, such as `toHavePrompt` and `toBeAbleToSelect`, are in `test/helpers/integrationhelper.js`.

Run it alone, then everything:

```
npx jasmine --config=./jasmine.json test/server/cards/MoltenGold.spec.js
npm test
npm run lint
```

## Kinds of ability

| The card says                                                                | Use                                                                        | Example                               |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------- |
| An action spell's text                                                       | `this.play`                                                                | `MoltenGold`                          |
| A cost, then an effect (a ready spell, or a unit's or Phoenixborn's ability) | `this.action`                                                              | `BloodTransfer`, `EnchantedViolinist` |
| "Summon a ..."                                                               | `this.summon('its-stub', ...)`                                             | the Summon spells                     |
| A reaction spell, after something happens                                    | `this.reaction`                                                            | `IceTrap`                             |
| A reaction spell, in time to change or stop it                               | `this.interrupt`                                                           | `GoldenVeil`                          |
| "When this unit comes into play"                                             | `this.entersPlay`                                                          | `Anchornaut`                          |
| "When this unit is destroyed"                                                | `this.destroyed`                                                           |                                       |
| Something that always happens after, or just before, an event                | `this.forcedReaction`, `this.forcedInterrupt`                              |                                       |
| Something true all the time                                                  | `this.persistentEffect`                                                    | `FrostFang`                           |
| What an alteration does to its unit                                          | `this.whileAttached`                                                       | `RootArmor`                           |
| A keyword                                                                    | its method in `Card.js`: `alert`, `unitGuard`, `inheritance`, `fearful`... | `Gilder`                              |

### Actions and costs

```javascript
this.action({
    title: 'Song of Sorrow',
    cost: [ability.costs.sideAction(), ability.costs.exhaust()],
    target: {
        cardType: BattlefieldTypes,
        controller: 'opponent',
        gameAction: ability.actions.dealDamage()
    }
});
```

A ready spell's action also needs `location: 'spellboard'`. Dice are `ability.costs.dice([new DiceCount(2, Level.Class, Magic.Charm)])`; the other costs are in `server/game/costs.js`. A use limit is `limit: ability.limit.perTurn(1)` or `perRound(1)`.

### Game actions and targets

What an ability does is a game action from `server/game/GameActions/`. Inside `target` it applies to what the player chose; outside it, usually to the card itself. Give it an object, or a function of `context` when the values depend on the game:

```javascript
gameAction: ability.actions.dealDamage((context) => ({
    amount: context.player.unitsInPlay.length
}));
```

`context.source` is the card with the ability, `context.player` the player using it, `context.target` what they chose and, in a triggered ability, `context.event` what triggered it.

A target takes `cardType`, `controller` (`'self'` or `'opponent'`, or either player's if left out), `cardCondition: (card, context) => ...`, `optional: true` when the player may choose none, `autoTarget` when there is no choice, and `activePromptTitle` for what the prompt asks. The heading above it is the card's name, unless you give a `promptTitle`.

**Wounds aren't damage.** Use `addDamageToken` where a card places or moves wounds, and `dealDamage` where it deals damage, which armour and other cards can prevent.

### One thing after another

`then` runs once the first part has happened (or always, with `alwaysTriggers: true`). `may` asks the player first, and `context.preThenEvent` is the first part's event:

```javascript
this.play({
    target: {
        cardType: BattlefieldTypes,
        gameAction: ability.actions.dealDamage((context) => ({
            amount: context.player.unitsInPlay.length
        }))
    },
    then: {
        alwaysTriggers: true,
        may: 'draw a card',
        gameAction: ability.actions.draw()
    }
});
```

### Reactions

`when` has the event's name, and a function that says whether this one counts:

```javascript
this.reaction({
    when: {
        onCardEntersPlay: (event, context) =>
            event.context.player === context.player.opponent &&
            BattlefieldTypes.includes(event.card.type) &&
            event.card.life <= 2
    },
    target: {
        autoTarget: (context) => context.event.card,
        gameAction: ability.actions.destroy()
    }
});
```

To find an event's name, look at a card that reacts to the same thing. [damage-events.md](damage-events.md) has the order of the events when damage is dealt.

### Lasting effects

A `persistentEffect` lasts while its card is in play. It applies to the card itself unless you give `match: (card, context) => ...`, and then to your own cards unless `targetController` is `'opponent'` or `'any'`. A `condition` turns it on and off.

For an effect that an ability starts, use `cardLastingEffect` with a `duration` of `'untilEndOfTurn'` or `'untilEndOfRound'`:

```javascript
gameAction: ability.actions.cardLastingEffect({
    duration: 'untilEndOfTurn',
    effect: ability.effects.modifyAttack(2)
});
```

The effects are in `server/game/effects.js`.

### Messages

Most game actions write their own line in the game log. For something else, give `effect`, where `{0}` is the target and `{1}` onwards come from `effectArgs`:

```javascript
effect: 'cancel the {1} ability',
effectArgs: (context) => context.event.context.ability.title
```

Messages are in the present tense with no full stop. A prompt says briefly what to choose, such as "Choose a unit to destroy".

## Testing well

- **Test against the card's text**, not what the code does now.
- **For a fix, see the test fail first**, without the fix.
- **To show that a reaction isn't offered**, check that its prompt is missing and the next one is there. That the card is still in hand proves nothing.
- **Look up the units you use.** One with an ability of its own adds a prompt, and one with little life is destroyed, so check its `location` and not its `damage`.
- **Exhaust a card with `card.exhaust()`.** Setting `card.exhausted` does nothing.
- **To see what the game is asking**, print `this.player1.formatPrompt()`, or set a breakpoint in the card's code.

Then try the card in a real game: the [README](../README.md#run-the-site) explains how to run the site. Restart the lobby and the game node after a change.
