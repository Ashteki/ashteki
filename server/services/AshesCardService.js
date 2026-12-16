const monk = require('monk');

const logger = require('../log.js');
const { loadCards } = require('./CardDataLoader');
const { isRestricted } = require('./ReleaseDates');

class AshesCardService {
    /**
     * Card data comes from data/cards/*.json, read once and kept in memory. Alt arts are in MongoDB.
     * options.cardDirectory and options.now (a function returning a Date) are for tests.
     */
    constructor(configService, db, options = {}) {
        if (!db) {
            const mongoUrl = process.env.MONGO_URL || configService.getValue('mongo');
            db = monk(mongoUrl);
        }

        this.alts = db.get('altarts');
        this.cardDirectory = options.cardDirectory;
        this.now = options.now || (() => new Date());
    }

    loadCardData() {
        if (!this.cardData) {
            this.cardData = loadCards(this.cardDirectory);
        }

        return this.cardData;
    }

    replaceAlts(alts) {
        return this.alts.remove({}).then(() => this.alts.insert(alts));
    }

    getAltArts() {
        return this.alts
            .find(
                {},
                {
                    sort: {
                        name: 1
                    }
                }
            )
            .then((results) => {
                return results;
            })
            .catch((err) => {
                logger.info(err);
            });
    }

    getAllCards(options) {
        return Promise.resolve()
            .then(() => {
                const now = this.now();
                let cards = {};

                this.loadCardData().forEach((card) => {
                    // restricted depends on the date, so work it out on every call
                    const restricted = isRestricted(card, now);
                    if (options && options.shortForm) {
                        cards[card.stub] = {
                            name: card.name,
                            type: card.type,
                            stub: card.stub,
                            imageStub: card.imageStub ? card.imageStub : card.stub,
                            id: card.stub,
                            conjurations: card.conjurations,
                            phoenixborn: card.phoenixborn,
                            copies: card.copies,
                            deckType: card.deckType,
                            dice: card.dice,
                            altDice: card.altDice,
                            // the deck editor adds the dice a card needs
                            magicCost: card.magicCost,
                            effectMagicCost: card.effectMagicCost,
                            behaviourCard: card.behaviorCard,
                            ultimateCard: card.ultimateCard,
                            blood: card.blood,
                            restricted: restricted
                        };
                    } else {
                        cards[card.stub] = { ...card, restricted: restricted };
                    }
                });
                const chains = this.getChainedList();
                chains.forEach((c) => {
                    if (cards[c]) {
                        cards[c].isChained = true;
                    }
                });

                return cards;
            })
            .catch((err) => {
                logger.info(err);
            });
    }

    getChainedList() {
        return [
            'eras-end',
            'explosive-growth',
            'golden-veil',
            'hypnotize',
            'meteor',
            'psychic-vampire',
            'river-skald',
            'silver-paladin',
            'summon-shining-hydra',
            'take-to-the-skies'
        ];
    }
}

module.exports = AshesCardService;
