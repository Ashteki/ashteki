const PlayerAction = require('./PlayerAction');

/**
 * The target player looks at the top cards of their own deck, chooses one to discard, and the
 * others go to the bottom of the deck.
 */
class DiscardFromTopCardsAction extends PlayerAction {
    setDefaultProperties() {
        this.amount = 2;
    }

    setup() {
        super.setup();
        this.name = 'discardFromTopCards';
        this.effectMsg = 'make {0} discard one of the top cards of their deck';
    }

    canAffect(player, context) {
        return this.amount > 0 && player.deck.length > 0 && super.canAffect(player, context);
    }

    getEvent(player, context) {
        return super.createEvent('unnamedEvent', { player, context }, () => {
            const cards = player.deck.slice(0, this.amount);
            context.game.addMessage(
                '{0} looks at the top {1} card(s) of their deck',
                player,
                cards.length
            );

            if (cards.length === 1) {
                this.discardOne(player, cards[0], cards, context);
                return;
            }

            context.game.promptWithHandlerMenu(player, {
                activePromptTitle: 'Choose a card to discard',
                context: context,
                cards: cards,
                cardHandler: (card) => this.discardOne(player, card, cards, context)
            });
        });
    }

    discardOne(player, chosen, cards, context) {
        const others = cards.filter((c) => c !== chosen);
        context.game.addMessage('{0} discards {1}', player, chosen);
        context.game.actions.discard().resolve(chosen, context);

        if (others.length > 0) {
            others.forEach((c) => player.moveToBottom(c));
            context.game.addMessage(
                '{0} places {1} card(s) on the bottom of their deck',
                player,
                others.length
            );
        }
    }
}

module.exports = DiscardFromTopCardsAction;
