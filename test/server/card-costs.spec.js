const fs = require('fs');
const path = require('path');

const cardDirectory = path.join(__dirname, '../../data/cards');
const magics = [
    'ceremonial',
    'charm',
    'illusion',
    'natural',
    'divine',
    'sympathy',
    'time',
    'artifice',
    'astral',
    'rage'
];

// magicCost and effectMagicCost repeat costs that are also in `cost` and `text`
describe('card cost data', function () {
    const cards = fs
        .readdirSync(cardDirectory)
        .filter((file) => file.endsWith('.json'))
        .flatMap((file) => JSON.parse(fs.readFileSync(path.join(cardDirectory, file))).results);

    it('has a magicCost with as many dice as the cost', function () {
        const wrong = cards.filter((card) => {
            const costDice = (card.cost || []).reduce((sum, cost) => {
                // the parts of a parallel cost take the same number of dice
                const match = /^(\d+) \[\[(basic|\w+:\w+)\]\]/.exec([cost].flat()[0]);
                return sum + (match ? Number(match[1]) : 0);
            }, 0);
            const magicDice = Object.values(card.magicCost || {}).reduce((a, b) => a + b, 0);
            return costDice !== magicDice;
        });

        expect(wrong.map((card) => card.stub)).toEqual([]);
    });

    it("has the effectMagicCost of each Phoenixborn's ability", function () {
        const wrong = cards.filter((card) => {
            if (card.type !== 'Phoenixborn' || !card.text) {
                return false;
            }

            const cost = {};
            for (const [, count, magic] of card.text.matchAll(/(\d+) \[\[(basic|\w+:\w+)\]\]/g)) {
                cost[magic] = Number(count);
            }

            const data = card.effectMagicCost || {};
            return (
                Object.keys(cost).length !== Object.keys(data).length ||
                Object.keys(cost).some((magic) => cost[magic] !== data[magic])
            );
        });

        expect(wrong.map((card) => card.stub)).toEqual([]);
    });

    it('names only real magics', function () {
        const wrong = cards.filter((card) =>
            Object.keys({ ...card.magicCost, ...card.effectMagicCost })
                .flatMap((key) => key.split(' / '))
                .some((part) => {
                    const [magic, level] = part.split(':');
                    return (
                        part !== 'basic' &&
                        !(magics.includes(magic) && /^(class|power)$/.test(level))
                    );
                })
        );

        expect(wrong.map((card) => card.stub)).toEqual([]);
    });

    // the card filter and the deck list's highlight read altDice
    it('has both magics of a parallel cost in altDice', function () {
        const wrong = cards.filter((card) =>
            Object.keys({ ...card.magicCost, ...card.effectMagicCost })
                .filter((key) => key.includes(' / '))
                .flatMap((key) => key.split(' / '))
                .some((part) => !(card.altDice || []).includes(part.split(':')[0]))
        );

        expect(wrong.map((card) => card.stub)).toEqual([]);
    });
});
