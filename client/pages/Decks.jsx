import React from 'react';
import { ButtonGroup } from 'react-bootstrap';
import { NavLink } from 'react-router-dom';

import './Decks.scss';

// The decks page: its headings, which are links, above the section for the current URL
const Decks = ({ children }) => (
    <div className='decks-container full-height'>
        <div className='lobby-card'>
            <ButtonGroup as='nav' role='navigation' className='decks-sections' aria-label='Decks'>
                <NavLink className='btn btn-primary' to='/decks/published'>
                    Published
                </NavLink>
                <NavLink className='btn btn-primary' to='/decks' end>
                    My Decks
                </NavLink>
                <NavLink className='btn btn-primary' to='/decks/precons'>
                    Precons
                </NavLink>
            </ButtonGroup>
            {children}
        </div>
    </div>
);

Decks.displayName = 'Decks';

export default Decks;
