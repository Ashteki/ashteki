import React from 'react';
import ConcedeLeave from './ConcedeLeave';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCogs, faWrench } from '@fortawesome/free-solid-svg-icons';
import classNames from 'classnames';
import { useSelector } from 'react-redux';

const GameMenu = ({ onSettingsClick, onManualModeClick }) => {
    const currentGame = useSelector((state) => state.lobby.currentGame);
    const user = useSelector((state) => state.account.user);
    const isSpectating = !currentGame?.players[user?.username];

    const manualClassNames = classNames('game-menu-item', {
        'text-danger': currentGame.manualMode
    })

    return (
        <>
            <div className='game-menu-header'>
                <ConcedeLeave />
                <span>|&nbsp;Round {currentGame.round} | </span>
                <a
                    href='#'
                    onClick={onSettingsClick}
                    className='pr-1 pl-1 game-menu-item'
                    title='Settings'
                >
                    <FontAwesomeIcon icon={faCogs} className='game-menu-icon' />
                </a>
                <span>&nbsp;|&nbsp;</span>
                {!isSpectating && (
                    <>
                        <a
                            href='#'
                            className={manualClassNames}
                            onClick={onManualModeClick}
                            title='Manual Mode'
                        >
                            <FontAwesomeIcon icon={faWrench} className='game-menu-icon' />
                        </a>
                    </>
                )}
            </div>

        </>
    );
};

export default GameMenu;
