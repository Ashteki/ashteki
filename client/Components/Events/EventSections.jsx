import React from 'react';
import { ButtonGroup } from 'react-bootstrap';
import { NavLink } from 'react-router-dom';

import '../../pages/Decks.scss';

// The headings of the events pages, which are links: the tournaments and each league
const EventSections = () => (
    <ButtonGroup as='nav' className='decks-sections' aria-label='Events'>
        <NavLink className='btn btn-primary' to='/events'>
            Tournaments
        </NavLink>
        <NavLink className='btn btn-primary' to='/leagues/phx'>
            Phoenix League
        </NavLink>
        <NavLink className='btn btn-primary' to='/leagues/ffl'>
            First Five League
        </NavLink>
    </ButtonGroup>
);

export default EventSections;
