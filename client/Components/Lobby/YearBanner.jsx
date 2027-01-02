import React from 'react';
import { Link } from 'react-router-dom';

import './YearBanner.scss';

// The year in review to offer, and the day to stop: both to be changed for the next one
const year = 2026;
const until = new Date('2027-02-01T00:00:00Z');

// Leads to the user's year in review
const YearBanner = () => {
    if (new Date() >= until) {
        return null;
    }

    return (
        <Link to={`/wrapped/${year}`} className='year-banner'>
            <span className='year-banner-year'>{year}</span>
            <span className='year-banner-text'>
                <strong>Your year in Ashes</strong>
                <span>Your Phoenixborn, decks, dice and best moments</span>
            </span>
            <span className='year-banner-go' aria-hidden='true'>
                ›
            </span>
        </Link>
    );
};

export default YearBanner;
