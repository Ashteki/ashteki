const AbilityDsl = require('../../../abilitydsl');
const Behaviour = require('../../../solo/Behaviour');
const BehaviourCard = require('../../../solo/BehaviourCard');

class ArgaiaBehaviour extends BehaviourCard {
    getBehaviour(behaviourRoll, phase) {
        if (![1, 2, 3].includes(phase)) {
            throw new Error('Unexpected chimera phase (behaviour)');
        }

        if (behaviourRoll < 1 || behaviourRoll > 12) {
            throw new Error('Unexpected behaviour roll');
        }

        if (behaviourRoll === 12) {
            return new Behaviour(
                behaviourRoll,
                { main: 'Reveal.', side: 'Place 1 Red Rains token on the Chimera' },
                () => {
                    this.doAddRedRains();
                    this.doReveal();
                }
            );
        }

        if (behaviourRoll >= 10) {
            return new Behaviour(
                behaviourRoll,
                {
                    main: 'Reveal. Attach a Red Feather conjured alteration spell to revealed aspect'
                },
                () => this.doRedFeather(this.doReveal())
            );
        }

        if (behaviourRoll >= 7) {
            return this.getSideBehaviour(behaviourRoll, phase);
        }

        if (behaviourRoll === 1 && phase === 1) {
            return new Behaviour(behaviourRoll, { main: 'Reveal.' }, () => this.doReveal());
        }

        // the highest roll in each phase that attacks with an aspect already in play
        const attackUpTo = { 1: 4, 2: 3, 3: 2 }[phase];
        if (behaviourRoll <= attackUpTo) {
            return new Behaviour(behaviourRoll, { main: 'Attack, if able. If not, Reveal.' }, () =>
                this.canAttack() ? this.doAttack() : this.doReveal()
            );
        }

        return new Behaviour(behaviourRoll, { main: 'Reveal. Attack with revealed aspect.' }, () =>
            this.doAttack(this.doReveal())
        );
    }

    // rolls 7 to 9: the side action differs in each phase
    getSideBehaviour(behaviourRoll, phase) {
        if (phase === 3) {
            return new Behaviour(
                behaviourRoll,
                {
                    main: 'Reveal.',
                    side: "Remove the top card of the opposing player's draw pile from the game"
                },
                () => {
                    this.doRemoveTopCard();
                    this.doReveal();
                }
            );
        }

        return new Behaviour(
            behaviourRoll,
            {
                main: 'Reveal.',
                side:
                    phase === 1
                        ? 'Raise 1 basic rage die one level'
                        : 'Raise 2 basic rage dice one level'
            },
            () => {
                this.doRageRaise(phase);
                this.doReveal();
            }
        );
    }

    // part of the main action, so it has no side action cost
    doRedFeather(aspect) {
        const ability = this.behaviour({
            target: {
                autoTarget: () => aspect,
                gameAction: AbilityDsl.actions.attachConjuredAlteration({
                    conjuredAlteration: 'red-feather'
                })
            }
        });

        this.game.resolveAbility(ability.createContext(this.owner));
    }

    doRemoveTopCard() {
        const ability = this.behaviour({
            cost: AbilityDsl.costs.sideAction(),
            gameAction: AbilityDsl.actions.purge((context) => ({
                target: context.player.opponent.deck.slice(0, 1),
                showMessage: true
            }))
        });

        this.game.resolveAbility(ability.createContext(this.owner));
    }
}

ArgaiaBehaviour.id = 'argaia-behaviour';

module.exports = ArgaiaBehaviour;
