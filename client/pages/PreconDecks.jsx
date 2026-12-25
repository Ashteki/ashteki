import React from 'react';
import { useSelector } from 'react-redux';
import { Tab, TabList, TabPanel, Tabs } from 'react-tabs';

import DeckListEx from '../Components/Decks/DeckListEx';
import DeckTypeInfo from '../Components/Decks/DeckTypeInfo';

// The groups of precon decks: the tab's title, the group's list in state.cards, and its DeckTypeInfo
const groups = [
    { title: 'Ascendancy', list: 'ascendancyDecks', deckType: 'ascendancy' },
    { title: 'Reborn', list: 'standaloneDecks', deckType: 'precon' },
    { title: 'Red Rains', list: 'pveDecks', deckType: 'pveDecks' },
    { title: 'First Adventure', list: 'firstAdventureDecks', deckType: 'firstadventure' },
    { title: 'Adventuring Party', list: 'adventuringPartyDecks', deckType: 'aparty' },
    { title: 'Dual Duel', list: 'dualDuelDecks', deckType: 'dualduel' },
    { title: 'One Collection Battlebox', list: 'oneCollectionDecks', deckType: 'onecollection' }
];

// The Precons section of the decks page (/decks/precons), for anyone to see
const PreconDecks = () => {
    const cardState = useSelector((state) => state.cards);
    // restricted precons (unreleased, withdrawn or held back) are only for deck verifiers
    const showRestricted = useSelector((state) => state.account.user?.permissions?.canVerifyDecks);

    // both load when the site opens, which can be on this page
    const hasCards = Object.keys(cardState.cards || {}).length > 0;
    if (!hasCards || !cardState.standaloneDecks) {
        return <div>Loading decks...</div>;
    }

    return (
        <Tabs>
            <TabList>
                {groups.map((group) => (
                    <Tab key={group.list}>{group.title}</Tab>
                ))}
            </TabList>
            {groups.map((group) => (
                <TabPanel key={group.list}>
                    <DeckTypeInfo deckType={group.deckType} />
                    <DeckListEx
                        decks={cardState[group.list].filter(
                            (deck) => showRestricted || !deck.restricted
                        )}
                    />
                </TabPanel>
            ))}
        </Tabs>
    );
};

PreconDecks.displayName = 'PreconDecks';

export default PreconDecks;
