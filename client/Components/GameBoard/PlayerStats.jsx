import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import classNames from 'classnames';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faWrench,
    faList,
    faCogs,
    faHistory,
    faBolt,
    faStickyNote
} from '@fortawesome/free-solid-svg-icons';
import { faComment } from '@fortawesome/free-regular-svg-icons';

import PlayerName from '../Site/PlayerName';
import Minus from '../../assets/img/Minus.png';
import Plus from '../../assets/img/Plus.png';
import FirstPlayerImage from '../../assets/img/firstplayer.png';
import Clock from './Clock';
import LifeRemaining from './LifeRemaining';
import './PlayerStats.scss';
import CardPileLink from './CardPileLink';
import { useDispatch, useSelector } from 'react-redux';
import { sendGameMessage } from '../../redux/actions';
import Droppable from './Droppable';
import ConcedeLeave from './ConcedeLeave';
import GameCountMenu from '../Navigation/GameCountMenu';
import ServerStatus from '../Navigation/ServerStatus';

// Once crowded, the bar needs this much room to spare before it isn't. The width measured with
// the text shown and with it hidden can differ by a pixel or so, which at the boundary would
// otherwise flip it back and forth on every render.
const UNCROWDED_MARGIN = 16;

/**
 * Whether the bar's items, with any collapsed server status text shown in full, are too wide for
 * one line. It measures (near enough) the same width whether that text is shown or not, so hiding
 * the text doesn't make it show again.
 * @param {React.RefObject<HTMLElement>} barRef
 * @returns {boolean}
 */
const useCrowded = (barRef) => {
    const [crowded, setCrowded] = useState(false);
    // Kept alongside the state so measure only sets it when it changes: setting the same value
    // from a layout effect that runs after every render can still re-render, and loop.
    const crowdedRef = useRef(false);

    const measure = useCallback(() => {
        const bar = barRef.current;
        if (!bar) {
            return;
        }

        const style = getComputedStyle(bar);
        const available =
            bar.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        let needed = 0;
        for (const item of bar.children) {
            needed += item.getBoundingClientRect().width;
        }

        for (const text of bar.querySelectorAll('.ping-text.collapsed')) {
            needed += text.scrollWidth;
        }

        const nowCrowded = crowdedRef.current
            ? needed > available - UNCROWDED_MARGIN
            : needed > available;
        if (nowCrowded !== crowdedRef.current) {
            crowdedRef.current = nowCrowded;
            setCrowded(nowCrowded);
        }
    }, [barRef]);

    // Items change width with the game state, and the bar with the window.
    useLayoutEffect(measure);
    useEffect(() => {
        const observer = new ResizeObserver(measure);
        observer.observe(barRef.current);
        return () => observer.disconnect();
    }, [measure, barRef]);

    return crowded;
};

const PlayerStats = ({
    activePlayer,
    actions,
    clockState,
    compactLayout,
    firstPlayer,
    isMe,
    leftMode,
    manualModeEnabled,
    onCardClick,
    onDeckNotesClick,
    onDiceHistoryClick,
    onDragDrop,
    onManualModeClick,
    onManualCommandsClick,
    onMenuItemClick,
    onTouchMove,
    onClockZero,
    onMessagesClick,
    unreadChat,
    onSettingsClick,
    showControls,
    onMouseOut,
    onMouseOver,
    phoenixborn,
    player,
    round,
    showManualMode,
    showContextItem,
    side,
    size,
    solo,
    survival
}) => {
    const dispatch = useDispatch();
    const currentGame = useSelector((state) => state.lobby.currentGame);
    const isReplay = currentGame?.isReplay;
    const user = useSelector((state) => state.account.user);
    const isSpectating = !currentGame?.players[user?.username];
    const { gameConnected, gameConnecting, gameResponse } = useSelector((state) => ({
        gameConnected: state.games.connected,
        gameConnecting: state.games.connecting,
        gameResponse: state.games.responseTime
    }));

    const showServerStatus = leftMode && side === 'top' && !isReplay;
    const barRef = useRef(null);
    const crowded = useCrowded(barRef);

    const cardPiles = player.cardPiles;

    const toggleLimited = () => {
        if (showControls) {
            dispatch(sendGameMessage('modifyLimited', player.limitedPlayed));
        }
    };

    const renderActions = () => {
        return (
            <div className='state'>
                {renderMainAction()}
                {renderSideAction()}
                {renderLimited()}
            </div>
        );
    };

    const renderChimeraPhase = () => {
        return (
            <>
                {survival && (
                    <div className='state'>
                        <span key={`survival`} className='action survival'>
                            SURVIVAL!
                        </span>
                    </div>
                )}
                <div className='state'>
                    <span key={`chimera-phase`} className='action chimera-phase'>
                        Phase {player.chimeraPhase}
                    </span>
                </div>
                <div className='state'>
                    <span key={`stamina`} className='action stamina'>
                        Stamina {player.stamina}
                    </span>
                </div>
            </>
        );
    };

    const renderLimited = () => {
        const value = !player.limitedPlayed;
        let actionClass = classNames('action', value ? '' : 'exhausted');
        return (
            <a
                href='#'
                key='limitedPlayed'
                className={actionClass}
                onClick={toggleLimited}
                title='reaction'
            >
                <FontAwesomeIcon icon={faBolt} />
            </a>
        );
    };

    const renderMainAction = () => {
        const actionValue = actions['main'];
        let actionClass = classNames('action', actionValue ? '' : 'exhausted');
        let diceFont = `phg-main-action`;
        return (
            <a
                href='#'
                key={`action-main`}
                className={actionClass}
                onClick={() => {
                    if (showControls) {
                        dispatch(sendGameMessage('modifyAction', 'main', actions['main']));
                    }
                }}
                title='main action'
            >
                <span className={diceFont}></span>
            </a>
        );
    };

    const renderSideAction = () => {
        const actionValue = actions['side'];
        let actionClass = classNames('action', actionValue ? '' : 'exhausted');
        let diceFont = `phg-side-action`;
        return (
            <>
                {showControls ? (
                    <a
                        href='#'
                        className='btn-stat'
                        onClick={() => {
                            dispatch(sendGameMessage('changeStat', 'side', -1));
                        }}
                    >
                        <img src={Minus} title='- side' alt='-' />
                    </a>
                ) : null}
                <span key={`action-side`} className={actionClass}>
                    {actionValue}
                    <span className={diceFont} title={`side action`}></span>
                </span>
                {showControls ? (
                    <a
                        href='#'
                        className='btn-stat'
                        onClick={() => {
                            dispatch(sendGameMessage('changeStat', 'side', 1));
                        }}
                    >
                        <img src={Plus} title='+ side' alt='+' />
                    </a>
                ) : null}
            </>
        );
    };

    const renderDroppableList = (source, child) => {
        return isMe ? (
            <Droppable onDragDrop={onDragDrop} source={source} manualMode={manualModeEnabled}>
                {child}
            </Droppable>
        ) : (
            child
        );
    };

    const playerAwol = player.awol ? 'awol' : '';
    let playerDisconnect = player.disconnected && !isReplay && (
        <div className='state'>
            <div className={`disconnected ${playerAwol}`}>Disconnected!</div>
        </div>
    );

    let playerAvatar = (
        <div className='state'>
            <PlayerName player={player} />
        </div>
    );

    let statsClass = classNames('panel player-stats', {
        'active-player': activePlayer
    });

    let firstPlayerToken = firstPlayer ? (
        <div className='state'>
            <img src={FirstPlayerImage} title='First Player' />
        </div>
    ) : (
        ''
    );

    let clock =
        !clockState || clockState.mode === 'off' ? null : (
            <div className='state'>
                <div className='state clock-frame'>
                    <div className='state'>
                        <Clock
                            secondsLeft={clockState.timeLeft}
                            mode={clockState.mode}
                            stateId={clockState.stateId}
                            onClockZero={onClockZero}
                        />
                    </div>
                </div>
            </div>
        );

    const pileProps = {
        isMe,
        onMenuItemClick,
        onTouchMove,
        manualMode: manualModeEnabled,
        onCardClick,
        onDragDrop,
        onMouseOut,
        onMouseOver,
        popupLocation: side,
        size
    };

    const archives = (
        <CardPileLink
            {...pileProps}
            cards={cardPiles.archives}
            className='archives'
            title='Conjurations'
            source='archives'
        />
    );

    const draw = (
        <CardPileLink
            {...pileProps}
            cards={cardPiles.deck}
            className='draw'
            numDeckCards={player.numDeckCards}
            title='Draw'
            source='deck'
        />
    );

    const hand = (
        <CardPileLink
            {...pileProps}
            cards={cardPiles.hand}
            className='hand-popup'
            title='Hand'
            source='hand'
        />
    );

    return (
        <div className={statsClass} ref={barRef}>
            {playerAvatar}
            {solo && !isMe && renderChimeraPhase()}
            <LifeRemaining phoenixborn={phoenixborn} />
            {renderActions()}
            {firstPlayerToken}
            {clock}
            {activePlayer && <div className='state first-player-state'>Active Player</div>}
            {(compactLayout || solo) && (
                <>
                    <div className='state'>{renderDroppableList('archives', archives)}</div>
                    <div className='state'>{renderDroppableList('draw', draw)}</div>
                    <div className='state'>{renderDroppableList('hand', hand)}</div>
                </>
            )}
            {playerDisconnect}
            {side === 'bottom' && (
                <div className='state chat-status'>
                    {player.deckNotes && (
                        <div className='state'>
                            <a href='#' className='pe-1 ps-1' title='Show deck notes'>
                                <FontAwesomeIcon icon={faStickyNote} onClick={onDeckNotesClick} />
                            </a>
                        </div>
                    )}
                    {!isSpectating && (
                        <div className='state'>
                            <a href='#' className='pe-1 ps-1' title='Show dice/card history'>
                                <FontAwesomeIcon
                                    icon={faHistory}
                                    onClick={onDiceHistoryClick}
                                ></FontAwesomeIcon>
                            </a>
                        </div>
                    )}
                    {showManualMode && (
                        <div className='state'>
                            <a
                                href='#'
                                className={manualModeEnabled ? 'text-danger' : ''}
                                onClick={onManualModeClick}
                            >
                                <FontAwesomeIcon icon={faWrench}></FontAwesomeIcon>
                                {!leftMode && <span className='ms-1'> Manual Mode</span>}
                            </a>
                            &nbsp;
                            <a href='#' className='pe-1 ps-1' title='Show manual command list'>
                                <FontAwesomeIcon icon={faList} onClick={onManualCommandsClick} />
                            </a>
                        </div>
                    )}

                    <div className='state'>
                        <a href='#' onClick={onSettingsClick} className='pe-1 ps-1'>
                            {!leftMode && <span className='ms-1'>Settings </span>}
                            <FontAwesomeIcon icon={faCogs}></FontAwesomeIcon>
                        </a>
                    </div>
                    <div className='state'>
                        <a href='#' onClick={onMessagesClick} className='ps-1' title='Toggle chat'>
                            <FontAwesomeIcon icon={faComment}></FontAwesomeIcon>
                            {unreadChat > 0 && (
                                <span
                                    className='badge rounded-pill bg-danger chat-unread'
                                    title={`${unreadChat} new chat messages`}
                                >
                                    {unreadChat}
                                </span>
                            )}
                        </a>
                    </div>
                </div>
            )}
            {!leftMode && side === 'top' && (
                <>
                    <div className='state chat-status'>
                        {showContextItem && <ConcedeLeave showText={true} />}
                        &nbsp;|&nbsp;
                        <GameCountMenu />
                        &nbsp;|&nbsp;
                        <ServerStatus
                            compact={crowded}
                            connected={gameConnected}
                            connecting={gameConnecting}
                            serverType='Game server'
                            responseTime={gameResponse}
                        />
                    </div>
                </>
            )}
            {showServerStatus && (
                <div className='state chat-status'>
                    <ServerStatus
                        compact={crowded}
                        connected={gameConnected}
                        connecting={gameConnecting}
                        serverType='Game server'
                        responseTime={gameResponse}
                    />
                </div>
            )}
        </div>
    );
};

PlayerStats.displayName = 'PlayerStats';

export default PlayerStats;
