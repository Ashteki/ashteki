const { CardType, Magic } = require('../../../constants.js');
const Card = require('../../Card.js');

class ScrapHound extends Card {
    setupCardAbilities(ability) {
        this.reaction({
            when: {
                onAttackersDeclared: (event, context) =>
                    // I'm the attacker
                    event.attackers.includes(context.source)
            },
            condition: (context) => !!this.getExhaustedArtificeDie(context.player),
            target: {
                activePromptTitle: 'Choose a ready spell to place the die on',
                cardType: CardType.ReadySpell,
                controller: 'self',
                gameAction: ability.actions.attachDie((context) => ({
                    upgradeDie: this.getExhaustedArtificeDie(context.player)
                }))
            }
        });

        this.persistentEffect({
            match: this,
            condition: () => this.upgrades.length > 0,
            effect: ability.effects.modifyAttack(() => this.getAbilityNumeric(1))
        });
    }

    getExhaustedArtificeDie(player) {
        return player.findDie((die) => die.magic === Magic.Artifice && die.exhausted);
    }
}

ScrapHound.id = 'scrap-hound';

module.exports = ScrapHound;
