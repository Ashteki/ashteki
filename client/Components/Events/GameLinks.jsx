import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';

import { loadGameRecord, loadGameReplay } from '../../redux/actions';
import DecksModal from './DecksModal';
import './GameLinks.scss';

const GameDecks = ({ game }) => {
    const dispatch = useDispatch();
    const hasToken = useSelector((state) => !!state.auth.token);
    const [shown, setShown] = useState(false);
    const [decks, setDecks] = useState();

    const handleShow = async () => {
        setShown(true);
        const response = await dispatch(loadGameRecord(game.gameId, hasToken));
        setDecks(response?.game?.decks || []);
    };

    return (
        <>
            <button type='button' className='game-links-decks' onClick={handleShow}>
                Decks
            </button>
            {shown && (
                <DecksModal
                    title={game.players.map(({ name }) => name).join(' and ')}
                    decks={decks}
                    onClose={() => setShown(false)}
                />
            )}
        </>
    );
};

/**
 * Links to a league or tournament game's replay, report and decks
 * @param {{ gameId: string, players: { name: string }[], hasReplay: boolean, hasDecks: boolean }} game
 */
const GameLinks = ({ game }) => {
    const dispatch = useDispatch();
    const user = useSelector((state) => state.account.user);

    return (
        <div className='game-links'>
            {/* the home screen shows the replay once it has loaded, on a board that needs a login */}
            {user && game.hasReplay && (
                <Link to='/' onClick={() => dispatch(loadGameReplay(game.gameId))}>
                    Replay
                </Link>
            )}
            {game.hasReplay ? (
                <Link to={`/games/report?gameId=${encodeURIComponent(game.gameId)}`}>Report</Link>
            ) : (
                <span className='game-links-none'>No replay</span>
            )}
            {game.hasDecks && <GameDecks game={game} />}
        </div>
    );
};

export default GameLinks;
