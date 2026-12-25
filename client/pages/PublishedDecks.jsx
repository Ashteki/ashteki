import React from 'react';
import { Col } from 'react-bootstrap';

import Panel from '../Components/Site/Panel';
import PublishedDeckList from '../Components/Decks/PublishedDeckList';

// The decks players have published (/decks/published), for anyone to see. A deck opens on its
// shared deck page, where it can be copied.
const PublishedDecks = () => (
    <Col lg={{ span: 8, offset: 2 }} className='full-height'>
        <Panel title='Published decks'>
            <p>
                Decks that players have published. To play one, choose it from the Published tab
                when you select a deck for a game. To add yours, open it in your decks, share it and
                choose Publish.
            </p>
            <PublishedDeckList />
        </Panel>
    </Col>
);

PublishedDecks.displayName = 'PublishedDecks';

export default PublishedDecks;
