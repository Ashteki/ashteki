const { CardType } = require('../../../constants.js');
const Card = require('../../Card.js');
const TriggeredAbilityContext = require('../../TriggeredAbilityContext.js');
const CardAbility = require('../../CardAbility.js');

class Copycat extends Card {
    setupCardAbilities(ability) {
        this.reaction({
            when: {
                onAbilityResolved: (event, context) =>
                    event.context.source.controller !== context.source.owner &&
                    // only trigger on the 'outermost' ability completion
                    !event.context.preThenEvent &&
                    ((event.context.source.type === CardType.ActionSpell &&
                        // ignore the playaction resolution events
                        event.context.event?.name === 'onCardPlayed') ||
                        (CardType.Phoenixborn === event.context.source.type &&
                            // don't copy PB reactions like Jessa screams
                            !(event.context instanceof TriggeredAbilityContext) &&
                            // not a 'then' step that resolved with no event before it
                            // (James Endersight's shuffle after finding no ally)
                            event.context.ability instanceof CardAbility &&
                            event.context.ability
                                .clone()
                                .meetsRequirements(context, ['allCost']) === '')) // this returns '' if ok
            },
            gameAction: ability.actions.resolveAbility((context) => ({
                ability: this.getAbility(context)
            }))
        });
    }

    getAbility(context) {
        let result = context.event.context.ability;
        if (context.event.context.preThenEvent) {
            result = context.event.context.preThenEvent.context.ability;
            // This next step deals with effect, then effect, then effect (e.g. Phoenix Barrage)
            if (context.event.context.preThenEvent.context.preThenEvent) {
                result = context.event.context.preThenEvent.context.preThenEvent.context.ability;
            }
        }
        return result.clone();
    }
}

Copycat.id = 'copycat';

module.exports = Copycat;
