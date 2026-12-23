const { BattlefieldTypes, ConjuredCardTypes } = require('../../constants');
const CardGameAction = require('./CardGameAction');

class DestroyAction extends CardGameAction {
    constructor(propertyFactory, isSacrifice = false) {
        super(propertyFactory);
        this.name = isSacrifice ? 'sacrifice' : 'destroy';
        this.effectMsg = isSacrifice ? 'sacrifice {0}' : 'destroy {0}';
    }

    setDefaultProperties() {
        this.damageEvent = null;
        this.tokenEvent = null;
        this.purge = false;
        this.showMessage = true;
        this.showAlert = false;
    }

    setup() {
        this.targetType = [...BattlefieldTypes];
    }

    canAffect(card, context) {
        return card.location === 'play area' && super.canAffect(card, context);
    }

    checkEventCondition(event) {
        return (
            // removing canAffect check here otherwise ondestroy reactions never trigger e.g. with undying heart
            event.card.checkRestrictions(this.name, event.context)
        );
    }

    getEvent(card, context) {
        card.moribund = true;
        const params = {
            card: card,
            context: context,
            damageEvent: this.damageEvent,
            tokenEvent: this.tokenEvent,
            purge: this.purge
        };
        return super.createEvent('onCardDestroyed', params, (event) => {
            const newDestination = ConjuredCardTypes.includes(event.card.type)
                ? 'archives'
                : event.purge
                  ? 'purged'
                  : 'discard';

            let message = '{0} is destroyed';
            if (event.purge) {
                message = message + ', and removed from the game';
            }
            if (this.showMessage) {
                event.context.game.addMessage(message, card);
            }
            if (this.showAlert) {
                context.game.queueUserAlert(context, {
                    style: 'danger',
                    // timed: true,
                    promptTitle: 'Unit Destroyed',
                    controls: [
                        {
                            type: 'targeting',
                            source: context.source.getShortSummary(),
                            targets: [event.card.getShortSummary()]
                        }
                    ],
                    menuTitle:
                        event.card.name + ' has been destroyed by ' + context.source.name + '!'
                });
            }
            event.context.game.onUnitDestroyed(card);
            event.card.moribund = true;
            event.card.skipDestroyCheck = false;
            if (context.game.attackState) {
                context.game.attackState.onUnitDestroyed(event.card, event.damageEvent);
            }
            event.whenCardDestroyed = context.game.getEvent(
                'whenCardDestroyed',
                {
                    card: event.card,
                    context: context,
                    condition: (event) => event.card.location === 'play area',
                    triggeringEvent: event,
                    destination: newDestination
                },
                () => {
                    return true;
                }
            );
            event.leavesPlayEvent = context.game.getEvent(
                'onCardLeavesPlay',
                {
                    card: event.card,
                    context: context,
                    condition: (event) => event.card.location === 'play area',
                    triggeringEvent: event,
                    destination: newDestination
                },
                (leavesPlayEvent) => {
                    leavesPlayEvent.card.owner.moveCard(event.card, leavesPlayEvent.destination);
                    leavesPlayEvent.card.removed = true;
                }
            );
            event.whenCardDestroyed.leavesPlayEvent = event.leavesPlayEvent;
            event.whenCardDestroyed.addSubEvent(event.leavesPlayEvent);
            event.addSubEvent(event.whenCardDestroyed);
        });
    }
}

module.exports = DestroyAction;
