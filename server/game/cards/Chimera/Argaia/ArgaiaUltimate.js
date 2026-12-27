const { AspectTypes, CardType } = require('../../../../constants');
const AbilityDsl = require('../../../abilitydsl');
const UltimateCard = require('../../../solo/UltimateCard');

class ArgaiaUltimate extends UltimateCard {
    getUltimateAbility(phase) {
        switch (phase) {
            case 1:
                return this.ultimate({
                    title: 'Ultimate',
                    target: this.removeLeftmostUnit(),
                    then: this.featherLeftmostAspect()
                });
            case 2:
                return this.ultimate({
                    title: 'Ultimate',
                    target: this.removeLeftmostUnit(),
                    then: (context) =>
                        context.player.opponent.spellboard.length > 0
                            ? this.removeReadySpell(this.featherLeftmostAspect())
                            : this.featherLeftmostAspect()
                });
            case 3:
                return this.affrontAbility();
        }
    }

    removeLeftmostUnit() {
        return {
            mode: 'auto',
            aim: 'left',
            ignoreTargetCheck: true,
            gameAction: AbilityDsl.actions.purge({ showMessage: true })
        };
    }

    removeReadySpell(then) {
        return {
            title: 'Ultimate',
            alwaysTriggers: true,
            target: {
                activePromptTitle: 'Choose a ready spell to remove from the game',
                player: 'opponent',
                controller: 'opponent',
                ignoreTargetCheck: true,
                location: 'spellboard',
                cardType: CardType.ReadySpell,
                gameAction: AbilityDsl.actions.purge({ showMessage: true })
            },
            then: then
        };
    }

    featherLeftmostAspect() {
        return {
            alwaysTriggers: true,
            target: {
                mode: 'auto',
                aim: 'left',
                controller: 'self',
                cardType: AspectTypes,
                gameAction: AbilityDsl.actions.attachConjuredAlteration({
                    conjuredAlteration: 'red-feather'
                })
            }
        };
    }

    affrontAbility() {
        const affront = this.owner.unitsInPlay.find((c) => c.id === 'affront-to-the-phoenix');
        if (!affront) {
            return this.ultimate({
                title: 'Ultimate',
                gameAction: AbilityDsl.actions.summon({
                    conjuration: 'affront-to-the-phoenix',
                    leftmost: true
                })
            });
        }

        return this.ultimate({
            title: 'Ultimate',
            gameAction: AbilityDsl.actions.sequentialForEach({
                num: 2,
                action: AbilityDsl.actions.attachConjuredAlteration({
                    target: affront,
                    conjuredAlteration: 'red-feather'
                })
            }),
            then: {
                alwaysTriggers: true,
                gameAction: AbilityDsl.actions.removeAllTokens({
                    target: affront,
                    showMessage: true
                })
            }
        });
    }
}

ArgaiaUltimate.id = 'argaia-ultimate';

module.exports = ArgaiaUltimate;
