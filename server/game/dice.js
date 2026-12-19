const { Level, Magic } = require('../constants');

class Dice {
    static levelUp(die) {
        const level = die.level;
        if (die.magic === Magic.Rage) {
            switch (level) {
                case Level.Basic:
                    return Level.Power;
                case Level.Power:
                    return Level.Basic;
            }
        }

        switch (level) {
            case Level.Basic:
                return Level.Class;
            case Level.Class:
                return Level.Power;
            case Level.Power:
                return Level.Basic;
        }
        throw new Error('level not recognised');
    }

    static levelDown(die) {
        const level = die.level;
        if (die.magic === Magic.Rage) {
            switch (level) {
                case Level.Basic:
                    return Level.Power;
                case Level.Power:
                    return Level.Basic;
            }
        }

        switch (level) {
            case Level.Basic:
                return Level.Power;
            case Level.Class:
                return Level.Basic;
            case Level.Power:
                return Level.Class;
        }
        throw new Error('level not recognised');
    }

    static countBasic(dice) {
        return dice.filter((d) => d.level === 'basic').length;
    }

    static getRandomInt(max) {
        return Math.floor(Math.random() * Math.floor(max));
    }

    static d12Roll() {
        return this.getRandomInt(12) + 1;
    }

    // can diceReq be matched from the collection of dice?
    static canMatch(dice, diceReq) {
        const matchedDice = this.matchDice(dice, diceReq, true);
        // matched length == number of dice askedfor
        const expectedCount = Dice.getRequiredCount(diceReq);
        return matchedDice.length == expectedCount;
    }

    static getRequiredCount(diceReq) {
        return diceReq.reduce((acc, req) => {
            // if it's a parallel cost then return the count of the first item
            // ASSUMPTION: parallel dice costs will always ask for the same dice count.
            if (Array.isArray(req)) {
                return acc + req[0].count;
            }
            return acc + req.count;
        }, 0);
    }

    static matchDice(dice, diceReq, matchFirstParallel) {
        const availableDice = [...dice];
        const matchedDice = [];
        // sort dice basic -> class -> power so .find() will use class over power dice.
        availableDice.sort((a, b) => (a.level < b.level ? -1 : 1));

        let parallels = diceReq.filter((r) => Array.isArray(r));
        let directs = diceReq.filter((r) => !Array.isArray(r));
        let nonBasics = directs.filter((r) => r.level !== Level.Basic);
        let basics = directs.filter((r) => r.level === Level.Basic);
        nonBasics
            .sort((a, b) => (a.level > b.level ? -1 : 1)) // power first, then class, then basic
            .forEach((req) => {
                // support requests for multiples
                for (let i = 0; i < req.count; i++) {
                    Dice.findADie(availableDice, req, matchedDice);
                }
            });
        // there should only be one parallel dice cost, but anyway...
        parallels.forEach((p) => {
            if (!matchFirstParallel && p.every((p) => Dice.findDie(availableDice, p))) {
                // there's more than one type match, so exit
                return;
            }

            for (const item of p) {
                if (Dice.findADie(availableDice, item, matchedDice)) return;
            }
        });
        basics.forEach((req) => {
            // support requests for multiples
            for (let i = 0; i < req.count; i++) {
                Dice.findADie(availableDice, req, matchedDice);
            }
        });
        return matchedDice;
    }

    static findADie(availableDice, req, matchedDice = []) {
        const die = this.findDie(availableDice, req);

        if (die) {
            const index = availableDice.indexOf(die);
            if (index > -1) {
                availableDice.splice(index, 1);
            }
            matchedDice.push(die);
            return true;
        }
        return false;
    }

    static findDie(dice, req) {
        return dice.find(
            (d) =>
                d.level >= req.level &&
                !d.exhausted &&
                (d.magic == req.magic || req.level == 'basic')
        );
    }

    // a chat message fragment for a die of this magic and level
    static chatFragment(magic, level) {
        return {
            name: `${magic} ${level} die`,
            argType: 'die',
            level: level,
            magic: magic,
            code: Dice.getDieCode({ magic: magic, level: level })
        };
    }

    // message args for lowering or raising dice: "player2's [die] to [die], ..."
    static changeMessage(game, dice, change = 'lower') {
        const list = [].concat(dice || []).filter((die) => die);
        if (list.length === 0) {
            return 'no dice';
        }

        return list.map((die) => ({
            message: game.gameChat.getFormattedMessage(
                "{0}'s {1} to {2}",
                die.owner,
                die,
                Dice.chatFragment(
                    die.magic,
                    change === 'raise' ? die.raisedLevel : die.loweredLevel
                )
            )
        }));
    }

    static getDieCode(die) {
        let magic = die.magic[0];
        if (die.magic === Magic.Charm) {
            magic = 'h';
        }
        if (die.magic === Magic.Artifice) {
            magic = 'r';
        }

        return magic + die.level[0];
    }
}

module.exports = Dice;
