import React, { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEye } from '@fortawesome/free-solid-svg-icons';
import { useSelector } from 'react-redux';

import './SpectatorIcon.scss';

const SpectatorIcon = () => {
    const currentGame = useSelector((state) => state.lobby.currentGame);
    const spectatorCount = currentGame.spectators.length;
    const [showPopup, setShowPopup] = useState(false);

    const spectators = currentGame.spectators.map((spectator) => {
        return <li key={spectator.id}>{spectator.name}</li>;
    });
    let spectatorPopup = <ul className='spectator-list'>{spectators}</ul>;

    // Enter and leave, not over and out, which also fire on moving between the icon's parts. The
    // list is inside the span, so the pointer can move onto it.
    return (
        <span
            className='spectator-icon'
            onMouseEnter={() => setShowPopup(spectatorCount > 0)}
            onMouseLeave={() => setShowPopup(false)}
        >
            <FontAwesomeIcon icon={faEye} /> {spectatorCount}
            {showPopup && spectatorPopup}
        </span>
    );
};

export default SpectatorIcon;
