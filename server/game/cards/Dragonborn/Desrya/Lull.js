const { BattlefieldTypes, CardType } = require('../../../../constants');
const AbilityDsl = require('../../../abilitydsl');
const ConjuredReactionCard = require('../../../solo/ConjuredReactionCard');

class Lull extends ConjuredReactionCard {
    getReactionProperties() {
        return {
            target: {
                activePromptTitle: 'Choose a unit or Phoenixborn to exhaust',
                player: 'opponent',
                controller: 'opponent',
                cardType: [...BattlefieldTypes, CardType.Phoenixborn],
                cardCondition: (card) => !card.exhausted,
                gameAction: AbilityDsl.actions.exhaust({ showMessage: true })
            }
        };
    }
}

Lull.id = 'lull';

module.exports = Lull;
