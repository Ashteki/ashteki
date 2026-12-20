import React from 'react';
import CardInspector from './CardInspector';
import ActivePlayerPrompt from './ActivePlayerPrompt';
import TimeLimitClock from './TimeLimitClock';
import Clock from './Clock';
import { useSelector } from 'react-redux';
import CardLog from './CardLog';
import GameMenu from './GameMenu';
import CardLogEx from './CardLogEx';
import ReplayControls from './ReplayControls';
import classNames from 'classnames';

const Sidebar = ({
    thisPlayer,
    onCommand,
    onMouseOver,
    onMouseOut,
    onTimerExpired,
    onClockZero,
    onSettingsClick,
    onManualModeClick,
    onManualCommandsClick,
    leftMode,
    hideContent,
    chat
}) => {
    const currentGame = useSelector((state) => state.lobby.currentGame);
    const isReplay = currentGame?.isReplay;
    const manualMode = useSelector((state) => state.lobby.currentGame.manualMode);

    const logArea = thisPlayer.inspectionCard ? (
        <CardInspector card={thisPlayer.inspectionCard} />
    ) : (
        <>
            {!leftMode && !chat && (
                <div className='timer-log-area'>
                    <CardLog
                        items={currentGame.cardLog}
                        onMouseOut={onMouseOut}
                        onMouseOver={onMouseOver}
                    />
                </div>
            )}
            {leftMode && (
                <CardLogEx
                    items={currentGame.cardLog}
                    onMouseOut={onMouseOut}
                    onMouseOver={onMouseOver}
                />
            )}
        </>
    );

    function getClocks(currentGame, player, onClockZero) {
        const clocks = [];
        if (currentGame.useGameTimeLimit) {
            if (currentGame.gameTimeLimit && currentGame.gameTimeLimitStarted) {
                clocks.push(
                    <TimeLimitClock
                        timeLimitStarted={currentGame.gameTimeLimitStarted}
                        timeLimitStartedAt={currentGame.gameTimeLimitStartedAt}
                        timeLimit={currentGame.gameTimeLimit}
                    />
                );
            }
            if (player.clock) {
                clocks.push(
                    <Clock
                        secondsLeft={player.clock.timeLeft}
                        mode={player.clock.mode}
                        stateId={player.clock.stateId}
                        onClockZero={onClockZero}
                    />
                );
            }
        }
        return clocks;
    }

    let clocks = getClocks(currentGame, thisPlayer, onClockZero);

    const panelClass = classNames('prompt-area', 'panel', {
        manual: manualMode,
        'with-chat': !!chat
    });
    return (
        <div className={panelClass}>
            {leftMode && (
                <GameMenu onSettingsClick={onSettingsClick} onManualModeClick={onManualModeClick} />
            )}
            {logArea}
            {chat && <div className='sidebar-chat'>{chat}</div>}
            <div className='inset-pane'>
                {isReplay ? (
                    <ReplayControls />
                ) : hideContent ? null : (
                    <ActivePlayerPrompt
                        promptState={thisPlayer.promptState}
                        onButtonClick={onCommand}
                        onMouseOver={onMouseOver}
                        onMouseOut={onMouseOut}
                        onTimerExpired={onTimerExpired}
                        phase={currentGame.currentPhase}
                    />
                )}
                {clocks.length > 0 && (
                    <div className='time-limit-clock card bg-dark border-primary'>{clocks}</div>
                )}
            </div>
        </div>
    );
};

export default Sidebar;
