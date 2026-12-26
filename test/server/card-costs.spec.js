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
});
