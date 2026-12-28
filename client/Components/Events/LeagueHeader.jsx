import React from 'react';

import { discordInviteUrl } from '../../constants';
import PictureButton from '../Lobby/PictureButton';
import LeagueMembership from './LeagueMembership';
import './LeagueHeader.scss';

const leagues = {
    phx: {
        name: 'Phoenix League',
        imageClass: 'league',
        description:
            'The ranked league, played with constructed decks and a 30 minute chess clock. ' +
            'Players in Phoenix League earn invites to the annual Collection of Ashes.'
    },
    ffl: {
        name: 'First Five League',
        imageClass: 'ffl',
        description:
            'The casual league: games are unranked and have no clock. ' +
            'It runs all year round, so you can join in at any time.'
    }
};

// What a league is, with its picture, above its rounds, games and standings
const LeagueHeader = ({ tag }) => {
    const league = leagues[tag];
    if (!league) {
        return null;
    }

    return (
        <div className='league-header'>
            <PictureButton text={tag.toUpperCase()} imageClass={league.imageClass} disabled />
            <div className='league-header-text'>
                <h1>{league.name}</h1>
                <p>{league.description}</p>
                <p>
                    Rounds are paired on the{' '}
                    <a href={discordInviteUrl} target='_blank' rel='noopener noreferrer'>
                        Ashes Discord
                    </a>
                    . Play your match from the League button on the home screen.
                </p>
                <LeagueMembership key={tag} tag={tag} name={league.name} />
            </div>
        </div>
    );
};

export default LeagueHeader;
