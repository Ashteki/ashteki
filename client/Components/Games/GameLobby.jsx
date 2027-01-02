import React, { useState } from 'react';
import { shallowEqual, useSelector, useDispatch } from 'react-redux';
import { Col, Row } from 'react-bootstrap';

import NewGame from './NewGame';
import GameList from './GameList';
import PendingGame from './PendingGame';
import PasswordGame from './PasswordGame';
import AlertPanel from '../Site/AlertPanel';
import discordTextLogo from '../../assets/img/discord-logo-white.svg';

import './GameLobby.scss';
import { useEffect } from 'react';
import {
    startNewGame,
    joinPasswordGame,
    sendSocketMessage,
    setPlayDeck
} from '../../redux/actions';
import { useRef } from 'react';
import PictureButton from '../Lobby/PictureButton';
import TrendingDeck from '../Lobby/TrendingDeck';
import YearBanner from '../Lobby/YearBanner';
import LeaguePairings from './LeaguePairings';
import LinkDiscordModal from './LinkDiscordModal';
import LoadReplay from './LoadReplay';
import { useLocation, useNavigate } from 'react-router-dom';
import { discordInviteUrl } from '../../constants';
import { gameTypes } from '../../util';
import { toast } from 'react-toastify';
import { canPlayBot } from '../../botAccess.mjs';
import { playDeckAction } from '../../playDeck.mjs';

const GameLobby = ({ gameId }) => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const filters = [
        { name: 'casual', label: 'Casual' },
        { name: 'competitive', label: 'Ranked' }
    ];
    const filterDefaults = {};

    for (const filter of filters) {
        filterDefaults[filter.name] = true;
    }

    const { games, newGame, currentGame, passwordGame, playDeck } = useSelector(
        (state) => ({
            games: state.lobby.games,
            newGame: state.lobby.newGame,
            currentGame: state.lobby.currentGame,
            passwordGame: state.lobby.passwordGame,
            playDeck: state.lobby.playDeck
        }),
        shallowEqual
    );
    const user = useSelector((state) => state.account.user);
    const botAccess = useSelector((state) => state.lobby.botAccess);
    const gameError = useSelector((state) => state.lobby.gameError);
    const discordLinkUrl = useSelector((state) => state.lobby.discordLinkUrl);
    const showBot = canPlayBot(user, botAccess);
    const [currentFilter, setCurrentFilter] = useState(filterDefaults);
    const [showPairings, setShowPairings] = useState(false);
    const [replayLoad, setReplayLoad] = useState(false);
    const topRef = useRef(null);

    useEffect(() => {
        if ('Notification' in window) {
            if (Notification.permission !== 'granted' && Notification.requestPermission) {
                Notification.requestPermission(() => {});
            }
        }

        let filter = localStorage.getItem('gameFilter');
        if (filter) {
            setCurrentFilter(JSON.parse(filter));
        }
    }, []);

    useEffect(() => {
        if (!currentGame && gameId && games.length > 0) {
            const game = games.find((x) => x.id === gameId);

            if (!game) {
                toast.error('The game you tried to join was not found.');
            } else {
                if (!game.started && Object.keys(game.players).length < 2) {
                    if (game.needsPassword) {
                        dispatch(joinPasswordGame(game, 'Join'));
                    } else {
                        dispatch(sendSocketMessage('joingame', gameId));
                    }
                } else {
                    if (game.needsPassword) {
                        dispatch(joinPasswordGame(game, 'Watch'));
                    } else {
                        dispatch(sendSocketMessage('watchgame', game.id));
                    }
                }
            }
            navigate('/', { replace: true });
        }
    }, [currentGame, dispatch, gameId, games]);

    // "Play this deck": selects the deck once the user is in a game
    const username = user?.username;
    useEffect(() => {
        const action = playDeck
            ? playDeckAction(currentGame, username, playDeck.preconGroup)
            : 'wait';
        if (action === 'wait') {
            return;
        }

        dispatch(setPlayDeck(undefined));
        if (action === 'select') {
            dispatch(
                sendSocketMessage(
                    'selectdeck',
                    currentGame.id,
                    true,
                    playDeck.id,
                    !!playDeck.preconGroup
                )
            );
        } else {
            toast.info(`${playDeck.name} can't be played in this format.`);
        }
    }, [playDeck, currentGame, username, dispatch]);

    // back from linking their Discord account, which they did to play a league match
    const playMatch = useLocation().state?.playMatch;
    const isConnected = useSelector((state) => state.lobby.connected);
    useEffect(() => {
        if (playMatch && isConnected && username) {
            navigate('.', { replace: true, state: null });
            dispatch(sendSocketMessage('playmatch', playMatch));
        }
    }, [playMatch, isConnected, username, dispatch, navigate]);

    // why the lobby refused to make or start a game
    useEffect(() => {
        if (gameError) {
            toast.error(gameError.message);
            dispatch({ type: 'CLEAR_GAME_ERROR' });
        }
    }, [gameError, dispatch]);

    const handleNewGameClick = (gameType) => {
        if (!user) {
            return;
        }

        if (gameType === 'league') {
            setShowPairings(!showPairings);
        } else {
            dispatch(startNewGame(gameType));
        }
    };

    const handleReplayClick = () => {
        if (!user) {
            return;
        }

        setReplayLoad(true);
    };

    const hidePairings = () => {
        setShowPairings(false);
    };

    const newGameText = currentGame?.started === false ? currentGame.name : 'Start a new game';
    const homeDisplay = !newGame && !replayLoad && !showPairings && currentGame?.started !== false;
    return (
        <div className='container'>
            {discordLinkUrl && (
                <LinkDiscordModal
                    url={discordLinkUrl}
                    onClose={() => dispatch({ type: 'CLEAR_DISCORD_LINK_NEEDED' })}
                />
            )}
            <Row>
                <Col md='6'>
                    <div className={homeDisplay ? undefined : 'lobby-card'}>
                        {!user && (
                            <div className='text-center'>
                                <AlertPanel type='warning'>
                                    Please log in to be able to start a new game
                                </AlertPanel>
                            </div>
                        )}
                        {playDeck && !replayLoad && !currentGame && (
                            <AlertPanel type='info'>
                                Playing with {playDeck.name}: start or join a{' '}
                                {playDeck.preconGroup === 'onecollection' &&
                                    'One Collection Battlebox or solo '}
                                game and it will be selected for you.{' '}
                                <button
                                    className='btn btn-secondary btn-sm'
                                    onClick={() => dispatch(setPlayDeck(undefined))}
                                >
                                    Cancel
                                </button>
                            </AlertPanel>
                        )}
                        {!homeDisplay && !showPairings && (
                            <div className='lobby-header'>{newGameText}</div>
                        )}
                        {homeDisplay && (
                            <>
                                {user && <YearBanner />}
                                <div className='game-buttons'>
                                    <div className='game-button-group'>
                                        <PictureButton
                                            text='2 Player'
                                            imageClass='pvp'
                                            onClick={() => handleNewGameClick(gameTypes.pvp)}
                                        />
                                        <PictureButton
                                            text='League'
                                            header='Discord'
                                            headerClass='discord'
                                            imageClass='league'
                                            onClick={() => handleNewGameClick(gameTypes.league)}
                                        />
                                        <PictureButton
                                            text='Replay'
                                            imageClass='replay'
                                            onClick={() => handleReplayClick('replay')}
                                        />
                                    </div>
                                    <div className='game-button-group'>
                                        <PictureButton
                                            text='Dragonborn'
                                            imageClass='dragonborn'
                                            onClick={() => handleNewGameClick(gameTypes.dragonborn)}
                                        />
                                        <PictureButton
                                            text='Chimera'
                                            imageClass='chimera'
                                            onClick={() => handleNewGameClick(gameTypes.chimera)}
                                        />
                                        {showBot && (
                                            <PictureButton
                                                text='Bound Soul'
                                                // later, by who it is open to: 'Premium' for
                                                // supporters, no header for everyone
                                                header='Alpha Test'
                                                imageClass='bot'
                                                onClick={() => handleNewGameClick(gameTypes.bot)}
                                            />
                                        )}
                                    </div>
                                    <div className='game-button-group'>
                                        <PictureButton
                                            text='Cards'
                                            imageClass='cards-link'
                                            onClick={() => navigate('/cards')}
                                        />
                                        <PictureButton
                                            text='Decks'
                                            imageClass='decks-link'
                                            onClick={() => navigate('/decks')}
                                        />
                                        <PictureButton
                                            text='Results'
                                            imageClass='records-link'
                                            onClick={() => navigate('/results')}
                                        />
                                    </div>
                                </div>
                            </>
                        )}

                        {replayLoad && <LoadReplay onCancel={() => setReplayLoad(false)} />}
                        {newGame && <NewGame />}
                        {currentGame?.started === false && <PendingGame />}
                        {showPairings && (
                            <LeaguePairings
                                onCancelClick={hidePairings}
                                onPlayClick={hidePairings}
                            />
                        )}
                    </div>
                    <div ref={topRef}>{passwordGame && <PasswordGame />}</div>
                </Col>
                <Col md='6'>
                    {homeDisplay && <TrendingDeck />}
                    <div className='lobby-card'>
                        <div className='lobby-header'>Game List</div>

                        <div className='game-list'>
                            {games.length === 0 ? (
                                <div className='no-games-notice'>
                                    No games are currently in progress
                                </div>
                            ) : (
                                <GameList
                                    games={games}
                                    gameFilter={currentFilter}
                                    onJoinOrWatchClick={() => topRef.current.scrollIntoView(false)}
                                />
                            )}
                        </div>
                    </div>

                    <div className='lobby-card'>
                        <a
                            className='link-box-item lobby-content'
                            target='_blank'
                            rel='noopener noreferrer'
                            href={discordInviteUrl}
                        >
                            <div>
                                <h2 className='lobby-header'>
                                    <img src={discordTextLogo} className='textlogo' />
                                    Join the Ashes Discord!
                                </h2>
                                <div className='d-none d-sm-block'>
                                    <ul className='two-column'>
                                        <li>Find other players</li>
                                        <li>Talk strategy</li>
                                        <li>Get deckbuilding advice</li>
                                        <li>Join a league or tournament</li>
                                        <li>Ask rules questions</li>
                                        <li>Report a bug</li>
                                    </ul>
                                </div>
                            </div>
                        </a>
                    </div>
                </Col>
            </Row>
        </div>
    );
};

export default GameLobby;
