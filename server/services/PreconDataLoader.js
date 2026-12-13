const fs = require('fs');
const path = require('path');

const defaultDirectory = path.join(__dirname, '../../data/decks');

// The precon files, their group number and group name. The client groups decks by groupName.
const preconFiles = [
    { file: 'precon-core.json', preconGroup: 1, groupName: 'reborn' },
    { file: 'precon-aparty.json', preconGroup: 2, groupName: 'aparty' },
    { file: 'first-adventure.json', preconGroup: 4, groupName: 'firstadventure' },
    { file: 'chimera.json', preconGroup: 5, groupName: 'chimera' },
    { file: 'dragonborn.json', preconGroup: 7, groupName: 'dragonborn' },
    { file: 'precon-pve.json', preconGroup: 6, groupName: 'pve' },
    { file: 'precon-dualduel.json', preconGroup: 8, groupName: 'dualduel' },
    { file: 'one-collection.json', preconGroup: 10, groupName: 'onecollection' },
    { file: 'precon-ascendancy.json', preconGroup: 11, groupName: 'ascendancy' }
];

/**
 * Reads the precon deck files, in the order above. Each deck gets its preconGroup and groupName.
 * precon_id must be unique across all the files, because it becomes the deck's _id.
 */
function loadPrecons(directory = defaultDirectory, files = preconFiles) {
    const decks = [];
    const seenIds = new Map();

    for (const { file, preconGroup, groupName } of files) {
        const fileDecks = JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
        for (const deck of fileDecks) {
            if (seenIds.has(deck.precon_id)) {
                throw new Error(
                    `precon_id ${deck.precon_id} is in both ${seenIds.get(
                        deck.precon_id
                    )} and ${file}`
                );
            }

            seenIds.set(deck.precon_id, file);
            decks.push(Object.assign({}, deck, { preconGroup, groupName }));
        }
    }

    return decks;
}

module.exports = { loadPrecons, preconFiles };
