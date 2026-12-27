const ChimeraCard = require('../../../solo/ChimeraCard');

class EndOfArgaia extends ChimeraCard {
    getImageStub() {
        const level = this.level === 'H' ? 'heroic' : 'standard';
        return `https://cdn.ashteki.com/ashes/argaia/end-of-argaia-1p-${level}-${this.stage}.jpg`;
    }

    get setup() {
        const levelStage = this.level + this.stage;
        switch (levelStage) {
            case 'S1':
                return [2, 1, 2, 2];
            case 'S2':
                return [2, 1, 2, 1, 2];
            case 'S3':
                return [2, 1, 2, 1, 2, 1];
            case 'H1':
                return [2, 1, 2, 1, 1];
            case 'H2':
                return [2, 1, 2, 1, 2, 1];
            case 'H3':
                return [2, 1, 2, 1, 2, 1, 1];
            default:
                throw new Error('unrecognised chimera level / stage');
        }
    }

    get life() {
        switch (this.level) {
            case 'S':
                return 35;
            case 'H':
                return 40;
            default:
                throw new Error('unrecognised chimera level');
        }
    }
}

EndOfArgaia.id = 'end-of-argaia';

module.exports = EndOfArgaia;
