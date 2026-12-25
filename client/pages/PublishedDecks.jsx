import React from 'react';
import { Col } from 'react-bootstrap';
import { useSelector } from 'react-redux';
import { Tab, TabList, TabPanel, Tabs } from 'react-tabs';

import Panel from '../Components/Site/Panel';
import LikedDeckList from '../Components/Decks/LikedDeckList';
import PublishedDeckList from '../Components/Decks/PublishedDeckList';

// The decks players have published (/decks/published), for anyone to see, and the ones the user
// likes. A deck opens on its shared deck page, where it can be liked and copied.
const PublishedDecks = () => {
    const hasToken = useSelector((state) => !!state.auth.token);

    return (
        <Col lg={{ span: 8, offset: 2 }} className='full-height'>
            <Panel title='Published decks'>
                <p>
                    Decks that players have published. To play one, open it and choose Play this
                    deck, or pick it when you select a deck for a game. To add yours, open it in
                    your decks, share it and choose Publish.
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
            </Panel>
        </Col>
    );
};

PublishedDecks.displayName = 'PublishedDecks';

export default PublishedDecks;
