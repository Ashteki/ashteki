import React from 'react';
import { useSelector } from 'react-redux';
import { Tab, TabList, TabPanel, Tabs } from 'react-tabs';

import LikedDeckList from '../Components/Decks/LikedDeckList';
import PublishedDeckList from '../Components/Decks/PublishedDeckList';

// The Published section of the decks page (/decks/published): the decks players have published, for
// anyone to see, and the ones the user likes. A deck opens on its shared deck page, where it can be
// liked and copied.
const PublishedDecks = () => {
    const hasToken = useSelector((state) => !!state.auth.token);

    return (
        <>
            <p>
                Decks that players have published. To play one, open it and choose Play this deck,
                or pick it when you select a deck for a game. To add yours, open it in My Decks,
                share it and choose Publish.
            </p>
            <Tabs>
                <TabList>
                    <Tab>All</Tab>
                    {hasToken && <Tab>Liked</Tab>}
                </TabList>
                <TabPanel>
                    <PublishedDeckList />
                </TabPanel>
                {hasToken && (
                    <TabPanel>
                        <LikedDeckList />
                    </TabPanel>
                )}
            </Tabs>
        </>
    );
};

PublishedDecks.displayName = 'PublishedDecks';

export default PublishedDecks;
