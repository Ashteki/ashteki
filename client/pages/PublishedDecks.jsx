import React from 'react';
import { useSelector } from 'react-redux';
import { Tab, TabList, TabPanel, Tabs } from 'react-tabs';

import LikedDeckList from '../Components/Decks/LikedDeckList';
import PublishedDeckList from '../Components/Decks/PublishedDeckList';

// The Published section of the decks page (/decks/published): the decks players have published, for
// anyone to see, and the ones the user likes. A logged-in user can play, like and clone them here or on
// a deck's own page.
const PublishedDecks = () => {
    const hasToken = useSelector((state) => !!state.auth.token);

    return (
        <>
            <p>
                Decks that players have published. To play one, choose Play this deck, or pick it
                when you select a deck for a game. To add yours, open it in My Decks, share it and
                choose Publish.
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
