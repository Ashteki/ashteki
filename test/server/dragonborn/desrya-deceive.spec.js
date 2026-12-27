describe('Desrya Deceive', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'dragonborn',
            player1: {
                phoenixborn: 'coal-roarkwin',
                inPlay: ['hammer-knight', 'iron-worker', 'anchornaut'],
                spellboard: [],
                dicepool: ['natural', 'natural', 'charm', 'charm']
            },
            player2: {
                dummy: true,
                phoenixborn: 'desrya',
                behaviour: 'scatha-behaviour',
                ultimate: 'desrya-ultimate',
                spellboard: [],
                inPlay: ['requiem'],
                dicepool: ['dragon', 'dragon', 'dragon', 'dragon', 'dragon'],
                archives: ['blindside', 'lull', 'wane']
            }
        });
        // so that it doesn't block
        this.requiem.exhaust();
        this.desrya.tokens.status = 2;

        this.nextSpell = (card) =>
            spyOn(this.player2.player, 'getRandomConjuredReaction').and.returnValue(card);
        this.attackDesrya = (...units) => {
            this.player1.clickAttack(this.desrya);
            units.forEach((unit) => this.player1.clickCard(unit));
            this.player1.clickDone();
        };
    });

    it('costs one token however many units attack, and sets the spell aside', function () {
        this.nextSpell(this.wane);
        this.attackDesrya(this.hammerKnight, this.ironWorker, this.anchornaut);

        expect(this.desrya.status).toBe(1);
        expect(this.wane.location).toBe('purged');
        expect(this.player2.player.archives.length).toBe(2);
    });

    it('does nothing without a status token', function () {
        this.desrya.tokens.status = 0;
        this.attackDesrya(this.ironWorker);

        expect(this.player2.player.archives.length).toBe(3);
        expect(this.player2.player.purged.length).toBe(0);
    });

    it('works while she is exhausted', function () {
        this.desrya.exhaust();
        this.nextSpell(this.wane);
        this.attackDesrya(this.ironWorker);

        expect(this.desrya.status).toBe(1);
        expect(this.wane.location).toBe('purged');
    });

    it('works when an aspect is attacked', function () {
        this.nextSpell(this.wane);
        this.player1.clickAttack(this.requiem);
        this.player1.clickCard(this.ironWorker);

        expect(this.desrya.status).toBe(1);
        expect(this.wane.location).toBe('purged');
    });

    it('does not respond to her own attacks', function () {
        this.desrya.tokens.status = 1;
        this.requiem.tokens.exhaustion = 0;
        this.player1.endTurn();

        expect(this.requiem.isAttacker).toBe(true);
        expect(this.desrya.status).toBe(1);
        expect(this.player2.player.archives.length).toBe(3);
    });

    it('all three return to the conjuration pile when two are set aside', function () {
        const player = this.player2.player;
        player.moveCard(this.lull, 'purged');
        this.nextSpell(this.wane);
        this.attackDesrya(this.ironWorker);

        expect(player.purged.length).toBe(0);
        expect(player.archives.map((c) => c.id).sort()).toEqual(['blindside', 'lull', 'wane']);
    });

    it('never reveals a spell that is set aside', function () {
        const player = this.player2.player;
        player.moveCard(this.lull, 'purged');
        const random = spyOn(Math, 'random');
        for (const value of [0, 0.3, 0.6, 0.99]) {
            random.and.returnValue(value);
            expect(player.getRandomConjuredReaction()).not.toBe(this.lull);
        }
    });

    describe('Wane', function () {
        it('takes 1 attack from the attackers until the end of the turn', function () {
            this.nextSpell(this.wane);
            const attack = this.hammerKnight.attack;
            this.attackDesrya(this.hammerKnight);

            expect(this.desrya.damage).toBe(attack - 1);
            expect(this.hammerKnight.attack).toBe(attack - 1);
            expect(this.ironWorker.attack).toBe(this.ironWorker.printedAttack);

            this.player1.endTurn();
            expect(this.hammerKnight.attack).toBe(attack);
        });
    });

    describe('Blindside', function () {
        it('deals 1 damage to each unit that is not attacking', function () {
            this.nextSpell(this.blindside);
            this.attackDesrya(this.hammerKnight);

            expect(this.player1).toBeAbleToSelect(this.ironWorker);
            expect(this.player1).toBeAbleToSelect(this.anchornaut);
            expect(this.player1).not.toBeAbleToSelect(this.hammerKnight);
            this.player1.clickCard(this.ironWorker);
            this.player1.clickCard(this.anchornaut);

            expect(this.hammerKnight.damage).toBe(0);
            expect(this.ironWorker.damage).toBe(1);
            expect(this.anchornaut.location).toBe('discard');
            expect(this.desrya.damage).toBe(this.hammerKnight.attack);
            expect(this.blindside.location).toBe('purged');
        });

        it('does nothing when every unit attacks', function () {
            this.nextSpell(this.blindside);
            this.attackDesrya(this.hammerKnight, this.ironWorker, this.anchornaut);

            expect(this.anchornaut.location).toBe('play area');
            expect(this.blindside.location).toBe('purged');
        });
    });

    describe('Lull', function () {
        beforeEach(function () {
            this.nextSpell(this.lull);
        });

        it('exhausting the only attacker ends the attack, with the main action spent', function () {
            this.attackDesrya(this.hammerKnight);
            expect(this.player1).toHavePrompt('Choose a unit or Phoenixborn to exhaust');
            this.player1.clickCard(this.hammerKnight);

            expect(this.hammerKnight.exhausted).toBe(true);
            expect(this.desrya.damage).toBe(0);
            expect(this.player1.actions.main).toBeFalsy();
            expect(this.game.attackState).toBeFalsy();
            expect(this.lull.location).toBe('purged');
            expect(this.player1).toHaveDefaultPrompt();
        });

        it('can exhaust the Phoenixborn, and the attack goes on', function () {
            this.attackDesrya(this.hammerKnight);
            this.player1.clickCard(this.coalRoarkwin);

            expect(this.coalRoarkwin.exhausted).toBe(true);
            expect(this.desrya.damage).toBe(this.hammerKnight.attack);
        });

        it('cannot choose an exhausted unit or one of hers', function () {
            this.ironWorker.exhaust();
            this.attackDesrya(this.hammerKnight);

            expect(this.player1).toBeAbleToSelect(this.anchornaut);
            expect(this.player1).not.toBeAbleToSelect(this.ironWorker);
            expect(this.player1).not.toBeAbleToSelect(this.desrya);
        });
    });
});
