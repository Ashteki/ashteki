import React from 'react';
import { faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';

import { discordInviteUrl } from '../../constants';

// What someone has to do in the Ashes Discord before they can play in a tournament or league
const DiscordNeeded = ({ membership }) => (
    <div className='event-warning'>
        <FontAwesomeIcon icon={faTriangleExclamation} />{' '}
        {membership === 'pending'
            ? 'You still have to accept the rules of the Ashes Discord. '
            : 'You need to be in the Ashes Discord to play. '}
        <a href={discordInviteUrl} target='_blank' rel='noopener noreferrer'>
            {membership === 'pending' ? 'Click here to open it' : 'Click here to join'}
        </a>
        , then try again.
    </div>
);

export default DiscordNeeded;
