const {
    Magic,
    BattlefieldTypes,
    CardType,
    UpgradeCardTypes,
    PhoenixbornTypes
} = require('../constants');
const AbilityDsl = require('./abilitydsl');
const DieAbility = require('./BaseActions/DieAbility');
const { Costs } = require('./costs');
const Dice = require('./dice');
const PlayableObject = require('./PlayableObject');

// Counts dice as they are made, so each player's dice history can list them in a fixed order
let created = 0;

class Die extends PlayableObject {
    constructor(owner, magic, level) {
        super(owner.game);
        this.copyEffect = 'copyDie';
        this.attachable = false;
        this.order = created++;

        this.owner = owner;
        this.controller = owner;
        this.magic = magic;
        this.level = level;
        this.exhausted = false;
        this.pinned = false;
    }

    clone() {
        return new Die(this.owner, this.magic, this.level);
    }

    get type() {
        return 'die';
    }

    getType() {
        return this.type;
    }

    get name() {
        return `${this.magic} ${this.level} die`;
    }

    getShortSummary() {
        return Object.assign(super.getShortSummary(), {
            uuid: this.uuid,
            magic: this.magic,
            level: this.level,
            type: this.getType()
        });
    }

    getMenu() {
        if (!this.game.manualMode) {
            return undefined;
        }
        const menu = [];
        if (this.magic !== Magic.Rage) {
            menu.push({ command: 'exhaust', text: 'Exhaust/Ready', menu: 'main' });
        }

        menu.push(
            { command: 'raise', text: 'Raise', menu: 'main' },
            { command: 'lower', text: 'Lower', menu: 'main' }
        );

        if ([Magic.Divine, Magic.Charm, Magic.Artifice, Magic.Astral].includes(this.magic)) {
            if (this.parent) {
                menu.push({ command: 'detach', text: 'Detach', menu: 'main' });
            } else {
                menu.push({ command: 'attach', text: 'Attach to card', menu: 'main' });
            }
        }
        menu.push({ command: 'click', text: 'Select Die', menu: 'main' });

        return menu;
    }

    use(player, ignoredRequirements = []) {
        let legalActions = this.getLegalActions(player, ignoredRequirements);

        if (legalActions.length === 0) {
            return false;
        } else if (legalActions.length === 1) {
            let action = legalActions[0];
            if (!this.game.activePlayer.confirmOneClick) {
                let context = action.createContext(player);
                this.game.resolveAbility(context);
                return true;
            }
        }

        let choices = legalActions.map((action) => action.title);
        let handlers = legalActions.map((action) => () => {
            let context = action.createContext(player);
            this.game.resolveAbility(context);
        });

        choices = choices.concat('Cancel');
        handlers = handlers.concat([() => true]);

        this.game.promptWithHandlerMenu(player, {
            activePromptTitle: 'Choose an ability:',
            source: this,
            choices: choices,
            handlers: handlers
        });

        return true;
    }

    getLegalActions(player, ignoredRequirements = []) {
        let actions = this.getActions();
        actions = actions.filter((action) => {
            let context = action.createContext(player);
            return !action.meetsRequirements(context, ignoredRequirements);
        });

        return actions;
    }

    getActions() {
        let actions = [];

        if (this.level == 'power') {
            actions.push(this.getPowerDieAction());
        }

        return actions.concat([], this.actions.slice());
    }

    get actions() {
        if (this.isBlank()) {
            return [];
        }

        return this.abilities.actions;
    }

    // targetOverrides are merged into the power's target before the ability is built, so
    // they apply to its selector (e.g. { cardType } to restrict what the die can target)
    getPowerDieAction(targetOverrides = {}) {
        const action = (properties) =>
            this.action(
                properties.target
                    ? { ...properties, target: { ...properties.target, ...targetOverrides } }
                    : properties
            );

        switch (this.magic) {
            case 'ceremonial':
                return action({
                    title: 'Ceremonial Dice Power',
                    cost: [Costs.sideAction(), Costs.exhaustDie()],
                    target: {
                        activePromptTitle: 'Choose an ally to return to hand',
                        controller: 'self',
                        cardType: 'Ally',
                        location: 'discard',
                        showCancel: true,
                        gameAction: this.game.actions.moveCard({ destination: 'hand' })
                    },
                    then: {
                        gameAction: this.game.actions.dealDamage({
                            amount: 1,
                            target: this.owner.phoenixborn
                        })
                    },
                    message: '{0} uses {1} to move {2} from discard to hand'
                });
            case 'illusion':
                return action({
                    title: 'Illusion Dice Power',
                    cost: [Costs.sideAction(), Costs.exhaustDie()],
                    target: {
                        targetsPlayer: true,
                        toSelect: 'die',
                        mode: 'upTo',
                        numDice: 2,
                        showCancel: true,
                        owner: 'opponent',
                        gameAction: this.game.actions.lowerDie()
                    },
                    message: "{0} uses {1} to lower {2} in opponent's dice pool",
                    changeDie: true
                });
            case 'natural':
                return action({
                    title: 'Natural Dice Power',
                    cost: [Costs.sideAction(), Costs.exhaustDie()],
                    target: {
                        activePromptTitle: 'Choose a unit to deal 1 damage to',
                        showCancel: true,
                        cardType: BattlefieldTypes,
                        gameAction: this.game.actions.dealDamage()
                    },
                    message: '{0} uses {1} to deal 1 damage to {2}'
                });
            case 'charm':
                return action({
                    title: 'Charm Dice Power',
                    cost: [Costs.sideAction(), Costs.exhaustDie()],
                    target: {
                        activePromptTitle: 'Choose a unit to place Charm power die on',
                        cardType: BattlefieldTypes,
                        cardCondition: (card) =>
                            !card.dieUpgrades.some((d) => d.magic === Magic.Charm),
                        controller: 'opponent',
                        showCancel: true,
                        gameAction: this.game.actions.attachDie((context) => ({
                            upgradeDie: context.source
                        }))
                    },
                    message: '{0} attaches {1} to {2}',
                    messageArgs: (context) => context.target
                });
            case 'divine':
                return action({
                    title: 'Divine Dice Power',
                    cost: [Costs.sideAction(), Costs.exhaustDie()],
                    target: {
                        activePromptTitle: 'Choose a unit to place Divine power die on',
                        cardType: BattlefieldTypes,
                        cardCondition: (card) =>
                            !card.dieUpgrades.some((d) => d.magic === Magic.Divine),
                        controller: 'self',
                        showCancel: true,
                        gameAction: this.game.actions.attachDie({ upgradeDie: this })
                    },
                    message: '{0} attaches {1} to {2}',
                    messageArgs: (context) => context.target
                });
            case 'sympathy':
                return action({
                    title: 'Sympathy Dice Power',
                    cost: [Costs.sideAction(), Costs.exhaustDie()],
                    gameAction: this.game.actions.draw(),
                    message: '{0} uses {1} to draw 1 card',
                    then: {
                        targets: {
                            myCard: {
                                activePromptTitle: 'You may choose a card to return to your deck',
                                controller: 'self',
                                location: 'hand',
                                optional: true
                            },
                            action: {
                                mode: 'select',
                                showCancel: true,
                                dependsOn: 'myCard',
                                player: 'self',
                                choices: {
                                    Top: this.game.actions.returnToDeck((context) => ({
                                        target: context.targets.myCard,
                                        shuffle: false,
                                        reveal: false
                                    })),
                                    Bottom: this.game.actions.returnToDeck((context) => ({
                                        bottom: true,
                                        target: context.targets.myCard,
                                        shuffle: false,
                                        reveal: false
                                    }))
                                }
                            }
                        }
                    }
                });
            case 'time':
                return action({
                    title: 'Time Dice Power',
                    cost: [Costs.sideAction(), Costs.exhaustDie()],
                    target: {
                        activePromptTitle: 'Choose a card to add a status token to',
                        controller: 'self',
                        cardType: BattlefieldTypes,
                        showCancel: true,
                        gameAction: this.game.actions.addStatusToken({ showMessage: true })
                    },
                    then: {
                        alwaysTriggers: true,
                        target: {
                            activePromptTitle: 'Choose a card to remove a status token from',
                            optional: true,
                            cardType: [
                                ...BattlefieldTypes,
                                CardType.ReadySpell,
                                ...UpgradeCardTypes
                            ],
                            cardCondition: (card) => card.status > 0,
                            gameAction: this.game.actions.removeStatus({ showMessage: true })
                        }
                    }
                });
            case 'artifice':
                return action({
                    title: 'Artifice Dice Power',
                    cost: [Costs.sideAction(), Costs.exhaustDie()],
                    target: {
                        activePromptTitle: 'Choose a card to place this die on',
                        controller: 'self',
                        showCancel: true,
                        gameAction: this.game.actions.attachDie({ upgradeDie: this })
                    },
                    message: '{0} attaches {1} to {2}',
                    messageArgs: (context) => context.target
                });
            case 'astral':
                return action({
                    title: 'Astral Dice Power',
                    cost: [Costs.sideAction(), Costs.exhaustDie()],
                    target: {
                        activePromptTitle: 'Choose a unit or phoenixborn to place this die on',
                        cardType: [...BattlefieldTypes, ...PhoenixbornTypes],
                        controller: 'self',
                        showCancel: true,
                        cardCondition: (card) =>
                            !card.dieUpgrades.some((d) => d.magic === Magic.Astral),
                        gameAction: this.game.actions.attachDie({ upgradeDie: this })
                    },
                    message: '{0} attaches {1} to {2}',
                    messageArgs: (context) => context.target
                });
        }
    }

    action(properties) {
        const action = new DieAbility(this, properties);
        if (action.printedAbility) {
            this.abilities.actions.push(action);
        }

        return action;
    }

    exhaust() {
        this.exhausted = true;
    }

    ready() {
        this.exhausted = false;
    }

    get raisedLevel() {
        return this.magic !== Magic.Rage && this.level == 'basic' ? 'class' : 'power';
    }

    get loweredLevel() {
        return this.magic !== Magic.Rage && this.level == 'power' ? 'class' : 'basic';
    }

    raise() {
        this.level = this.raisedLevel;
    }

    lower() {
        this.level = this.loweredLevel;
    }

    moveTo(targetLocation) {
        let originalLocation = this.location;
        this.location = targetLocation;

        if (originalLocation !== targetLocation) {
            this.updateAbilityEvents(originalLocation, targetLocation);
            this.updateEffects(originalLocation, targetLocation);
            this.game.emitEvent('onDieMoved', {
                die: this,
                originalLocation: originalLocation,
                newLocation: targetLocation
            });
        }
    }

    setupAbilities() {
        switch (this.magic) {
            case 'artifice':
            case 'illusion':
            case 'time':
                this.attachable = true;
                break;
            case 'charm':
                this.attachable = true;
                this.whileAttached({
                    effect: AbilityDsl.effects.modifyAttack(-1)
                });
                break;
            case 'divine':
                this.attachable = true;
                this.whileAttached({
                    effect: AbilityDsl.effects.modifyAttack(1)
                });
                break;
            case 'astral':
                this.attachable = true;
                this.forcedInterrupt({
                    condition: (context) => context.source.parent,
                    when: {
                        onDamageApplied: (event, context) =>
                            event.card === context.source.parent && event.amount > 0
                    },
                    effect: 'prevent 1 damage',
                    gameAction: [
                        AbilityDsl.actions.conditional({
                            condition: (context) => context.player.anyEffect('preventAstralReturn'),
                            falseGameAction: AbilityDsl.actions.detachDie((context) => ({
                                die: context.source
                            }))
                        }),
                        AbilityDsl.actions.preventDamage((context) => ({
                            event: context.event,
                            amount: 1
                        }))
                    ]
                });
                break;
        }
    }

    canPlayAsUpgrade() {
        return this.attachable;
    }

    isLimited() {
        return false;
    }

    roll() {
        if (!this.pinned) {
            const indexRoll = Dice.getRandomInt(6);
            this.level = this.getDieLevel(indexRoll);
            this.magic = this.getDieMagic(indexRoll);
        }
        this.exhausted = false;
    }

    getDieLevel(indexRoll) {
        let levels = ['power', 'class', 'class', 'class', 'basic', 'basic'];
        if (this.magic === Magic.Rage) {
            // Rage are only power and basic (50/50)
            levels = ['power', 'power', 'power', 'basic', 'basic', 'basic'];
        }
        return levels[indexRoll];
    }

    getDieMagic(indexRoll) {
        return this.magic;
    }
}

module.exports = Die;
