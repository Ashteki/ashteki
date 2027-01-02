const AspectCard = require('../../../solo/AspectCard');

class VolleyOfArrows extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.statusAbility({
            title: 'Volley of Arrows',
            log: 'each',
            gameAction: ability.actions.conditional({
                condition: (context) => context.player.archives.some((c) => c.id.includes('arrow')),
                trueGameAction: ability.actions.summon((context) => ({
                    conjuration: context.player.getRandomArrow()
                }))
            })
        });
    }
}

VolleyOfArrows.id = 'volley-of-arrows';

module.exports = VolleyOfArrows;
