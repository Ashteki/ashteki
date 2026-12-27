const AspectCard = require('../../../solo/AspectCard');

class Futurescrape extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.statusAbility({
            log: 'each',
            handler: (context) => {
                const opponent = context.player.opponent;
                const card = opponent.deck[0];
                const takeDamage = () =>
                    ability.actions
                        .dealDamage({ amount: 1 })
                        .resolve(opponent.phoenixborn, context);

                if (!card) {
                    takeDamage();
                    return;
                }

                this.game.addMessage('{0} reveals {1} from their draw pile', opponent, card);
                this.game.promptWithHandlerMenu(opponent, {
                    context: context,
                    activePromptTitle: `Discard ${card.name}, or take 1 damage?`,
                    controls: [
                        {
                            type: 'targeting',
                            source: context.source.getShortSummary(),
                            targets: [card.getShortSummary()],
                            // the client hides cards in a deck without it
                            forceReveal: true
                        }
                    ],
                    choices: ['Discard', 'Take 1 damage'],
                    handlers: [
                        () => {
                            this.game.addMessage('{0} discards {1}', opponent, card);
                            ability.actions.discard().resolve(card, context);
                        },
                        takeDamage
                    ]
                });
            }
        });
    }
}

Futurescrape.id = 'futurescrape';

module.exports = Futurescrape;
