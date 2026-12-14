const { BattlefieldTypes, UpgradeCardTypes } = require('../../../constants.js');
const Card = require('../../Card.js');

class TashCantasita extends Card {
    setupCardAbilities(ability) {
        // Steal shares the onDamageApplied interrupt window with damage prevention (e.g. an
        // astral die), so it still triggers when all of the damage is prevented
        this.forcedInterrupt({
            title: 'Steal',
            when: {
                onDamageApplied: (event, context) =>
                    event.damageEvent.card === context.player.opponent.phoenixborn &&
                    BattlefieldTypes.includes(event.damageSource.type) &&
                    event.damageEvent.fightEvent &&
                    event.damageEvent.damageSource.owner === context.player
            },
            limit: ability.limit.perTurn(1),
            gameAction: ability.actions.discardTopOfDeck((context) => ({
                target: context.player.opponent
            })),
            then: {
                target: {
                    cardType: UpgradeCardTypes,
                    location: 'discard',
                    controller: 'self',
                    gameAction: ability.actions.returnToHand({
                        location: 'discard',
                        showMessage: true
                    })
                }
            }
        });
    }
}

TashCantasita.id = 'tash-cantasita';

module.exports = TashCantasita;
