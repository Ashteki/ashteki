const Dice = require('../../../../server/game/dice');

describe('Desrya aspects', function () {
    beforeEach(function () {
        this.setup = (player2, player1 = {}) => {
            this.setupTest({
                mode: 'dragonborn',
                player1: Object.assign(
                    {
                        phoenixborn: 'coal-roarkwin',
                        inPlay: ['hammer-knight', 'iron-worker'],
                        spellboard: [],
                        dicepool: ['natural', 'natural', 'charm', 'charm'],
                        deck: ['purge', 'freezing-blast', 'molten-gold']
                    },
                    player1
                ),
                player2: Object.assign(
                    {
                        dummy: true,
                        phoenixborn: 'desrya',
                        behaviour: 'scatha-behaviour',
                        ultimate: 'desrya-ultimate',
                        spellboard: [],
                        inPlay: [],
                        dicepool: ['dragon', 'dragon', 'dragon', 'dragon', 'dragon'],
                        archives: ['blindside', 'lull', 'wane']
                    },
                    player2
                )
            });
        };
        // her turn, with a basic roll: attack, or else reveal
        this.herTurn = () => {
            spyOn(Dice, 'getRandomInt').and.returnValue(4);
            this.player1.actions.main = false;
            this.player1.endTurn();
        };
    });

    describe('Beckoning Call', function () {
        beforeEach(function () {
            this.setup({ threatZone: ['beckoning-call'] });
        });

        it('the next main action must be an attack', function () {
            this.herTurn();
            this.player1.clickOk();
            expect(this.beckoningCall.facedown).toBe(false);
            expect(this.player1.player.anyEffect('mustAttack')).toBe(true);

            this.player1.endTurn();
            expect(this.game.activePlayer).toBe(this.player1.player);
            expect(this.player1.actions.main).toBeTruthy();

            this.beckoningCall.exhaust();
            this.player1.clickAttack(this.beckoningCall);
            this.player1.clickCard(this.hammerKnight);
            expect(this.player1.actions.main).toBeFalsy();
        });

        it('does not hold a player with no unit able to attack', function () {
            this.hammerKnight.exhaust();
            this.ironWorker.exhaust();
            this.herTurn();
            this.player1.clickOk();
            // no attack from her on the turn after
            this.beckoningCall.tokens.exhaustion = 2;
            this.player1.endTurn();

            expect(this.player1.player.passedMain || this.game.round > 1).toBe(true);
        });

        it('lasts for one turn', function () {
            this.herTurn();
            this.player1.clickOk();
            this.beckoningCall.tokens.exhaustion = 2;
            this.player1.actions.main = false;
            this.player1.endTurn();

            expect(this.player1.player.anyEffect('mustAttack')).toBe(false);
        });
    });

    describe('Futurescrape', function () {
        beforeEach(function () {
            this.setup({ inPlay: ['futurescrape'] });
            this.futurescrape.tokens.status = 2;
            this.futurescrape.exhaust();
        });

        it('the player can discard the revealed card', function () {
            const [first, second] = this.player1.player.deck;
            this.herTurn();
            expect(this.player1).toHavePrompt(`Discard ${first.name}, or take 1 damage?`);
            const control = this.player1.currentPrompt().controls[0];
            expect(control.targets[0].id).toBe(first.id);
            expect(control.forceReveal).toBe(true);
            this.player1.clickPrompt('Discard');

            expect(this.futurescrape.status).toBe(1);
            expect(first.location).toBe('discard');
            expect(this.player1.player.deck[0]).toBe(second);
            expect(this.coalRoarkwin.damage).toBe(0);
        });

        it('or take 1 damage and leave it on top', function () {
            const first = this.player1.player.deck[0];
            this.herTurn();
            this.player1.clickPrompt('Take 1 damage');

            expect(this.player1.player.deck[0]).toBe(first);
            expect(this.coalRoarkwin.damage).toBe(1);
        });

        it('deals the damage when the draw pile is empty', function () {
            this.player1.player.deck.slice().forEach((c) => this.player1.moveCard(c, 'discard'));
            this.herTurn();

            expect(this.coalRoarkwin.damage).toBe(1);
        });
    });

    describe('Requiem', function () {
        beforeEach(function () {
            this.setup({ inPlay: ['requiem'] });
        });

        it('deals 2 damage to exhausted units and the exhausted Phoenixborn', function () {
            this.ironWorker.exhaust();
            this.coalRoarkwin.exhaust();
            this.herTurn();
            expect(this.player1).not.toBeAbleToSelect(this.hammerKnight);
            this.player1.clickCard(this.ironWorker);
            this.player1.clickCard(this.coalRoarkwin);

            expect(this.ironWorker.location).toBe('discard');
            expect(this.coalRoarkwin.damage).toBe(2);
            expect(this.hammerKnight.damage).toBe(0);
            expect(this.requiem.isAttacker).toBe(true);
        });

        it('does nothing when nothing is exhausted', function () {
            this.herTurn();

            expect(this.requiem.isAttacker).toBe(true);
            expect(this.coalRoarkwin.damage).toBe(0);
            expect(this.player1).toHavePrompt('Choose a blocker');
        });
    });

    describe('Stardust', function () {
        beforeEach(function () {
            this.setup({ inPlay: ['stardust'] });
            // her roll is not a basic die, so she doesn't guard it
            spyOn(Dice, 'getRandomInt').and.returnValue(1);
            this.destroy = () => {
                this.player1.clickAttack(this.stardust);
                this.player1.clickCard(this.ironWorker);
                if (this.player1.hasPrompt('Opponent guard roll')) {
                    this.player1.clickOk();
                }
            };
        });

        it('is a defender', function () {
            expect(this.stardust.anyEffect('defender')).toBe(true);
            expect(this.stardust.canAttack()).toBeFalsy();
        });

        it('lowers 2 dice when destroyed, without damage, even exhausted', function () {
            this.stardust.exhaust();
            this.destroy();
            this.player1.clickDie(0);
            this.player1.clickDie(1);
            this.player1.clickDone();

            expect(this.player1.dicepool[0].level).toBe('class');
            expect(this.player1.dicepool[1].level).toBe('class');
            expect(this.coalRoarkwin.damage).toBe(0);
            expect(this.stardust.location).toBe('discard');
            expect(this.desrya.damage).toBe(1);
        });

        it('with 1 die to lower, lowers it and deals 1 damage', function () {
            [0, 1, 2].forEach((i) => (this.player1.dicepool[i].level = 'basic'));
            this.stardust.exhaust();
            this.destroy();
            this.player1.clickDie(3);

            expect(this.player1.dicepool[3].level).toBe('class');
            expect(this.coalRoarkwin.damage).toBe(1);
            expect(this.stardust.location).toBe('discard');
        });

        it('with no dice to lower, deals 1 damage', function () {
            this.player1.dicepool.forEach((d) => (d.level = 'basic'));
            this.stardust.exhaust();
            this.destroy();

            expect(this.coalRoarkwin.damage).toBe(1);
            expect(this.stardust.location).toBe('discard');
        });
    });

    describe('Sunburst', function () {
        beforeEach(function () {
            this.setup({ threatZone: ['sunburst'] });
            this.reveal = (basicDice) => {
                this.player2.player.dice.forEach((die, i) => {
                    die.level = i < basicDice ? 'basic' : 'power';
                });
                this.herTurn();
                this.player1.clickOk();
                expect(this.sunburst.facedown).toBe(false);
            };
            this.count = (level) =>
                this.player2.player.dice.filter((die) => die.level === level).length;
        });

        it('raises 2 of 3 basic dice', function () {
            this.reveal(3);

            expect(this.count('basic')).toBe(1);
            expect(this.count('class')).toBe(2);
            expect(this.desrya.status).toBe(0);
            expect(this.coalRoarkwin.damage).toBe(0);
        });

        it('raising the last 2 gives a status token and 1 damage', function () {
            this.reveal(2);

            expect(this.count('basic')).toBe(5);
            expect(this.desrya.status).toBe(1);
            expect(this.coalRoarkwin.damage).toBe(1);
        });

        it('carries the second raise over a reset, with 1 damage only', function () {
            this.reveal(1);

            expect(this.count('basic')).toBe(4);
            expect(this.count('class')).toBe(1);
            expect(this.desrya.status).toBe(1);
            expect(this.coalRoarkwin.damage).toBe(1);
        });

        it('status tokens she already had deal no damage', function () {
            this.desrya.tokens.status = 2;
            // Deceive only answers attacks, so they stay
            this.reveal(3);

            expect(this.desrya.status).toBe(2);
            expect(this.coalRoarkwin.damage).toBe(0);
        });
    });

    describe('Supernova', function () {
        beforeEach(function () {
            this.setup({ inPlay: ['supernova'] });
            this.supernova.exhaust();
            this.deckSize = this.player1.player.deck.length;
        });

        it('only loses a token while others are left', function () {
            this.supernova.tokens.status = 2;
            this.herTurn();

            expect(this.supernova.status).toBe(1);
            expect(this.hammerKnight.damage).toBe(0);
            expect(this.player1.player.deck.length).toBe(this.deckSize);
        });

        it('the last token deals 1 damage to all units and discards 2 cards', function () {
            this.supernova.tokens.status = 1;
            this.herTurn();
            this.player1.clickCard(this.hammerKnight);
            this.player1.clickCard(this.ironWorker);

            expect(this.hammerKnight.damage).toBe(1);
            expect(this.ironWorker.damage).toBe(1);
            expect(this.player1.player.deck.length).toBe(this.deckSize - 2);
            expect(this.supernova.status).toBe(0);
        });

        it('does nothing without a token', function () {
            this.supernova.tokens.status = 0;
            this.herTurn();

            expect(this.hammerKnight.damage).toBe(0);
            expect(this.player1.player.deck.length).toBe(this.deckSize);
        });

        it('discards the cards when there are no units', function () {
            this.player1.player.unitsInPlay.forEach((c) => this.player1.moveCard(c, 'discard'));
            this.supernova.tokens.status = 1;
            this.herTurn();

            expect(this.player1.player.deck.length).toBe(this.deckSize - 2);
        });
    });
});
