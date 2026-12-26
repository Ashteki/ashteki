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
import { shallowEqual, useDispatch, useSelector } from 'react-redux';
import { sendGameMessage } from '../../redux/actions';
import Droppable from './Droppable';
import ConcedeLeave from './ConcedeLeave';
import GameCountMenu from '../Navigation/GameCountMenu';
import ServerStatus from '../Navigation/ServerStatus';

// Once some text is hidden, showing it again needs this much room to spare. The width measured
// with the text shown and with it hidden can differ by a pixel or so, which at the boundary would
// otherwise flip it back and forth on every render.
const UNCROWDED_MARGIN = 16;

// Text the bar hides, in this order, when its items don't fit on one line; it only wraps onto a
// second line once all of it is hidden. A whole item loses its padding and border too.
const COLLAPSE_STAGES = [
    { selector: '.active-player-text', wholeItem: true },
    { selector: '.button-text', wholeItem: false },
    { selector: '.ping-text', wholeItem: false },
    { selector: '.player-name .username', wholeItem: false }
];

/**
 * How many of COLLAPSE_STAGES the bar hides: the fewest that let its items fit on one line, or
 * all of them if nothing does. Hidden text is collapsed to no width rather than removed, so its
 * scrollWidth still says how wide it would be, and the bar measures the same whatever it hides.
 * Only the compact layout collapses the bar: with enabled false it hides nothing and lets the
 * bar wrap, as it did before.
 * @param {React.RefObject<HTMLElement>} barRef
 * @param {boolean} enabled
 * @returns {number}
 */
const useCollapseLevel = (barRef, enabled) => {
    const [level, setLevel] = useState(0);
    // Kept alongside the state so measure only sets it when it changes: setting the same value
    // from a layout effect that runs after every render can still re-render, and loop.
    const levelRef = useRef(0);

    const measure = useCallback(() => {
        const bar = barRef.current;
        if (!bar) {
            return;
        }

        if (!enabled) {
            if (levelRef.current !== 0) {
                levelRef.current = 0;
                setLevel(0);
            }

            return;
        }

        const style = getComputedStyle(bar);
        const available =
            bar.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);

        // The first item (the player's name) is never hidden whole, so it shows the padding and
        // border a hidden item would have.
        const first = bar.querySelector('.state');
        const firstStyle = first && getComputedStyle(first);
        const itemExtra = firstStyle
            ? parseFloat(firstStyle.paddingLeft) +
              parseFloat(firstStyle.paddingRight) +
              parseFloat(firstStyle.borderRightWidth)
            : 0;

        let needed = 0;
        for (const item of bar.children) {
            needed += item.getBoundingClientRect().width;
        }

        // What hiding each stage saves; the ones already hidden are added back, to give the
        // width with everything shown.
        const savings = COLLAPSE_STAGES.map((stage, index) => {
            const hidden = index < levelRef.current;
            let saving = 0;
            for (const text of bar.querySelectorAll(stage.selector)) {
                if (hidden) {
                    saving += text.scrollWidth + (stage.wholeItem ? itemExtra : 0);
                } else {
                    const shown = stage.wholeItem ? text.closest('.state') || text : text;
                    saving += shown.getBoundingClientRect().width;
                }
            }

            if (hidden) {
                needed += saving;
            }

            return saving;
        });

        let nowLevel = 0;
        for (; nowLevel < COLLAPSE_STAGES.length; nowLevel++) {
            const margin = nowLevel < levelRef.current ? UNCROWDED_MARGIN : 0;
            if (needed <= available - margin) {
                break;
            }

            needed -= savings[nowLevel];
        }

        if (nowLevel !== levelRef.current) {
            levelRef.current = nowLevel;
            setLevel(nowLevel);
        }
    }, [barRef, enabled]);

    // Items change width with the game state, and the bar with the window.
    useLayoutEffect(measure);
    useEffect(() => {
        const observer = new ResizeObserver(measure);
        observer.observe(barRef.current);
        return () => observer.disconnect();
    }, [measure, barRef]);

    return level;
};

const PlayerStats = ({
    activePlayer,
    actions,
    clockState,
    compactLayout,
    showPiles,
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
    onPileClick,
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
    const { gameConnected, gameConnecting, gameResponse } = useSelector(
        (state) => ({
            gameConnected: state.games.connected,
            gameConnecting: state.games.connecting,
            gameResponse: state.games.responseTime
        }),
        shallowEqual
    );

    const showServerStatus = leftMode && side === 'top' && !isReplay;
    const barRef = useRef(null);
    const collapseLevel = useCollapseLevel(barRef, compactLayout);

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

    // At small card size the Chimera's phase and stamina show only their numbers.
    const numbersOnly = size === 'small';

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
                    <span
                        key={`chimera-phase`}
                        className='action chimera-phase'
                        title={`Phase ${player.chimeraPhase}`}
                    >
                        {!numbersOnly && 'Phase '}
                        {player.chimeraPhase}
                    </span>
                </div>
                <div className='state'>
                    <span
                        key={`stamina`}
                        className='action stamina'
                        title={`Stamina ${player.stamina}`}
                    >
                        {!numbersOnly && 'Stamina '}
                        {player.stamina}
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
        <div className='state' title={player.name || player.username}>
            <PlayerName player={player} />
        </div>
    );

    let statsClass = classNames('panel player-stats', {
        'active-player': activePlayer,
        'full-layout': !compactLayout,
        'hide-active-player': collapseLevel > 0,
        'hide-button-text': collapseLevel > 1,
        'hide-names': collapseLevel > 3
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
            onPileClick={isMe ? onPileClick : undefined}
            player={player}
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
            {activePlayer && (
                <div className='state first-player-state'>
                    <span className='active-player-text'>Active Player</span>
                </div>
            )}
            {/* Otherwise the piles are on the board (see ownPilesOnBoard in GameBoard.jsx). */}
            {showPiles && (
                <>
                    <div className='state'>{renderDroppableList('archives', archives)}</div>
                    <div className='state'>{renderDroppableList('deck', draw)}</div>
                    {/* A player's own hand is on the board. */}
                    {!isMe && <div className='state'>{renderDroppableList('hand', hand)}</div>}
                </>
            )}
            {playerDisconnect}
            {side === 'bottom' && (
                <div className='state chat-status'>
                    {player.deckNotes && (
                        <div className='state'>
                            <a href='#' className='pe-1 ps-1' title='Show deck description'>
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
                                {!leftMode && (
                                    <span className='button-text'>&nbsp;&nbsp;Manual Mode</span>
                                )}
                            </a>
                            &nbsp;
                            <a href='#' className='pe-1 ps-1' title='Show manual command list'>
                                <FontAwesomeIcon icon={faList} onClick={onManualCommandsClick} />
                            </a>
                        </div>
                    )}

                    <div className='state'>
                        <a href='#' onClick={onSettingsClick} className='pe-1 ps-1'>
                            {!leftMode && <span className='button-text'>Settings&nbsp;</span>}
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
                            compact={collapseLevel > 2}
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
                        compact={collapseLevel > 2}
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
