const PlayerAction = require('./PlayerAction');

/**
 * The Dragonborn reveals one of its conjured reaction spells at random, resolves it and sets it
 * aside. Once two are set aside they go back to the conjuration pile.
 */
class ResolveConjuredReactionAction extends PlayerAction {
    setup() {
        super.setup();
        this.name = 'resolveConjuredReaction';
        this.effectMsg = 'reveal a random conjured reaction spell';
    }

    defaultTargets(context) {
        return context.player;
    }

    canAffect(player, context) {
        return (
            player.isDragonborn &&
            player.conjuredReactions.length > 0 &&
            super.canAffect(player, context)
        );
    }

    getEvent(player, context) {
        return super.createEvent('unnamedEvent', { player, context }, () => {
            const game = context.game;
            const spell = player.getRandomConjuredReaction();
            player.moveCard(spell, 'being played');
            game.cardUsed(spell, player);
            game.addMessage('{0} reveals {1}', context.source, spell);
            game.queueUserAlert(context, {
                timed: true,
                style: 'danger',
                promptTitle: 'Reaction Revealed!',
                menuTitle: `${context.source.name} reveals ${spell.name}`,
                controls: [{ type: 'targeting', source: spell.getShortSummary() }]
            });
            game.queueSimpleStep(() => {
                game.resolveAbility(spell.getReactionAbility().createContext(player));
            });
            game.queueSimpleStep(() => this.setAside(spell, player, game));
        });
    }

    setAside(spell, player, game) {
        player.moveCard(spell, 'purged');
        const setAside = player.setAsideReactions;
        if (setAside.length >= 2) {
            setAside.forEach((card) => player.moveCard(card, 'archives'));
            game.addMessage('{0} shuffles {1} back into its conjuration pile', player, setAside);
        }
    }
}

module.exports = ResolveConjuredReactionAction;
