import React from 'react';
import { Nav } from 'react-bootstrap';
import { NavLink } from 'react-router-dom';

import './Decks.scss';

// The decks page: its headings, which are links, above the section for the current URL
const Decks = ({ children }) => (
    <div className='decks-container full-height'>
        <div className='lobby-card'>
            <Nav variant='pills' className='decks-sections' aria-label='Decks'>
                <Nav.Link as={NavLink} to='/decks/published'>
                    Published
                </Nav.Link>
                <Nav.Link as={NavLink} to='/decks' end>
                    My Decks
                </Nav.Link>
                <Nav.Link as={NavLink} to='/decks/precons'>
                    Precons
                </Nav.Link>
            </Nav>
            {children}
        </div>
    </div>
);

Decks.displayName = 'Decks';

export default Decks;
