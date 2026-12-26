const logger = require('../log.js');
const { mainDb } = require('./db');
const { loadCards } = require('./CardDataLoader');
const { isRestricted } = require('./ReleaseDates');
const { ChainedList } = require('../game/chained');

// whether a card costs X dice, such as "X [[charm:class]]"
const hasXCost = (card) => (card.cost || []).flat().some((cost) => cost.startsWith('X '));

class AshesCardService {
    /**
     * Card data comes from data/cards/*.json, read once and kept in memory. Alt arts are in MongoDB.
     * options.cardDirectory and options.now (a function returning a Date) are for tests.
     */
    constructor(configService, db, options = {}) {
        if (!db) {
            db = mainDb(configService);
        }

        this.alts = db.collection('altarts');
        this.cardDirectory = options.cardDirectory;
        this.now = options.now || (() => new Date());
    }

    loadCardData() {
        if (!this.cardData) {
            this.cardData = loadCards(this.cardDirectory);
        }

        return this.cardData;
    }

    async replaceAlts(alts) {
        await this.alts.deleteMany({});
        if (alts.length > 0) {
            await this.alts.insertMany(alts);
        }

        return alts;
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
            .toArray()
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
                            // the deck editor adds the dice a card needs, and the deck stats
                            // add up the costs. An X cost isn't in magicCost
                            magicCost: card.magicCost,
                            xCost: hasXCost(card),
                            effectMagicCost: card.effectMagicCost,
                            // the effect cost can be paid more than once a round
                            effectRepeats: card.effectRepeats,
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
        return ChainedList;
    }
}

module.exports = AshesCardService;
