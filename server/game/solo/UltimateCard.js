const { Magic } = require('../../constants');
const AbilityDsl = require('../abilitydsl');
const PvEReadySpell = require('./PvEReadySpell');

class UltimateCard extends PvEReadySpell {
    get isMovable() {
        return false;
    }

    getImageStub() {
        return this.imageStub.replace('%s', this.owner.chimeraPhase);
    }

    createSnapshot() {
        const snapshot = super.createSnapshot();
        snapshot.imageStub = this.imageStub.replace('%s', this.owner.chimeraPhase);
        return snapshot;
    }

    getUltimateAbility(phase) {
        // override this in derived classes
    }

    getUnexhaustAbility() {
        return this.ultimate({
            target: {
                autoTarget: (context) => context.player.ultimate,
                gameAction: AbilityDsl.actions.removeExhaustion({ showMessage: true })
            }
        });
    }

    // One at a time: raising the last basic die resets them all, and any raises left carry on
    // with the reset dice
    raiseBasicDragonDice(numDice) {
        return this.ultimate({
            gameAction: AbilityDsl.actions.sequentialForEach({
                num: numDice,
                action: AbilityDsl.actions.raiseDie((context) => ({
                    target: context.source.owner.getBasicDice(Magic.Dragon, 1),
                    showMessage: true
                }))
            })
        });
    }
}

module.exports = UltimateCard;
