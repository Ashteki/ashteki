const { CardType } = require('../../../../constants');
const AbilityDsl = require('../../../abilitydsl');
const UltimateCard = require('../../../solo/UltimateCard');

class DesryaUltimate extends UltimateCard {
    getUltimateAbility(phase) {
        return this.lowerOpponentsDice(phase === 1 ? 1 : 2);
    }

    getProgressAbility(phase) {
        switch (phase) {
            case 1:
                return this.ultimate({
                    target: this.exhaustUnit('left'),
                    // a lone unit is both leftmost and rightmost
                    then: { alwaysTriggers: true, target: this.exhaustUnit('right') }
                });
            case 2:
                return this.aoEDamage(2, 'Dragonborn Ready Spell', {
                    alwaysTriggers: true,
                    target: this.chooseReadySpell(
                        'Choose a ready spell to shuffle into your draw pile',
                        AbilityDsl.actions.returnToDeck()
                    )
                });
            case 3:
                return this.ultimate({
                    target: this.chooseReadySpell(
                        'Choose a ready spell to discard',
                        AbilityDsl.actions.discard()
                    ),
                    then: {
                        alwaysTriggers: true,
                        gameAction: AbilityDsl.actions.dealDamage((context) => ({
                            target: context.player.opponent.phoenixborn,
                            amount: context.player.phoenixborn.status
                        })),
                        condition: (context) => context.player.phoenixborn.status > 0
                    }
                });
        }
    }

    exhaustUnit(aim) {
        return {
            mode: 'auto',
            aim: aim,
            gameAction: AbilityDsl.actions.exhaust({ showMessage: true })
        };
    }

    chooseReadySpell(title, gameAction) {
        return {
            activePromptTitle: title,
            player: 'opponent',
            controller: 'opponent',
            ignoreTargetCheck: true,
            location: 'spellboard',
            cardType: CardType.ReadySpell,
            gameAction: gameAction
        };
    }
}

DesryaUltimate.id = 'desrya-ultimate';

module.exports = DesryaUltimate;
