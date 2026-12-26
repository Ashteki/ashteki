import React from 'react';
import classNames from 'classnames';
import { Col } from 'react-bootstrap';

import { getRankedLabel } from '../../util';
import { getGameListSections } from '../../gameListSections.mjs';

import './GameList.scss';
import GameListItem from './GameListItem';

const GameList = ({ games, onJoinOrWatchClick }) => {
    return (
        <Col className='game-list'>
            {getGameListSections(games).map(({ gameType, waiting, games: sectionGames }) => (
                <div key={`${gameType}-${waiting}`}>
                    <div
                        className={classNames('game-header', {
                            'game-casual': gameType === 'casual',
                            'game-comp': gameType === 'competitive'
                        })}
                    >
                        {getRankedLabel(gameType)}
                        {waiting && ' - waiting for an opponent'} ({sectionGames.length})
                    </div>
                    {sectionGames.map((game) => (
                        <GameListItem
                            key={game.id}
                            game={game}
                            onJoinOrWatchClick={onJoinOrWatchClick}
                        />
                    ))}
                </div>
            ))}
        </Col>
    );
};

GameList.displayName = 'GameList';

export default GameList;
