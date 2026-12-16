const { BattlefieldTypes } = require('../../../constants.js');
const Card = require('../../Card.js');

class SeedsOfAggression extends Card {
    setupCardAbilities(ability) {
        this.play({
            targets: {
                myUnit: {
                    activePromptTitle: 'Choose a unit',
                    cardType: BattlefieldTypes,
                    controller: 'self'
                },
                theirs: {
                    dependsOn: 'myUnit',
                    activePromptTitle: "Choose an opponent's unit",
                    cardType: BattlefieldTypes,
                    controller: 'opponent',
                    gameAction: [
                        // either unit can be missing: copied by Copycat with no unit of
                        // the copier's own to choose
                        ability.actions.dealDamage((context) => ({
                            target: context.targets.theirs,
                            amount: context.targets.myUnit ? context.targets.myUnit.attack : 0,
                            sourceType: 'unit',
                            damageSource: context.targets.myUnit
                        })),
                        ability.actions.dealDamage((context) => ({
                            target: context.targets.myUnit,
                            amount: context.targets.theirs ? context.targets.theirs.attack : 0,
                            sourceType: 'unit',
                            damageSource: context.targets.theirs
                        }))
                    ]
                }
            }
        });
    }
}

SeedsOfAggression.id = 'seeds-of-aggression';

module.exports = SeedsOfAggression;
