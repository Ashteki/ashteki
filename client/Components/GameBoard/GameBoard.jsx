import React, { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import classNames from 'classnames';
import { clearZoom, sendGameMessage, sendTypingMessage, zoomCard } from '../../redux/actions';

import PlayerStats from './PlayerStats';
import PlayerRow from './PlayerRow';
import DiceHistory from './DiceHistory';
import CardZoom from './CardZoom';
import PlayerBoard from './PlayerBoard';
import GameChat from './GameChat';
import GameConfigurationModal from './GameConfigurationModal';
import Droppable from './Droppable';

import './GameBoard.scss';
import PlayerPBRow from './PlayerPBRow';
import DicePanel from './DicePanel';
import ManualCommands from '../../pages/ManualCommands';
import MovablePanel from './MovablePanel';
import WinLoseSplash from './WinLoseSplash';
import ChimeraRow from './ChimeraRow';
import DeckNotes from '../../pages/DeckNotes';
import BattleZone from './BattleZone';
import Sidebar from './Sidebar';
import { useNavigate } from 'react-router-dom';
import SplashPlayerPrompt from './SplashPlayerPrompt';
import ChatNotice from './ChatNotice';
import { keepScreenOn } from '../../wakeLock.mjs';
import { AUTO_CARD_SIZE, chooseCardSize, spellboardSlots, upgradeStack } from '../../cardSizes.mjs';
import useElementSize from './useElementSize';

const placeholderPlayer = {
    cardPiles: {
        cardsInPlay: [],
        discard: [],
        hand: [],
        purged: [],
        spells: [],
        deck: [],
        archives: []
    },
    activePlayer: false,
    firstPlayer: false,
    numDeckCards: 0,
    actions: {
        main: false,
        side: false
    },
    title: null,
    user: null,
    dice: []
};

// The chat button's choice is kept on this device. In the full layout the chat only opens and
// closes with that button. In the compact layout's left mode it also closes when the window is
// (or becomes) narrow, though the player can open it again, and opens when it becomes wide unless
// the player last closed it. In the compact layout's right mode a narrow window puts the chat
// above the prompt, costing no width, so it stays as the player chose.
const CHAT_OPEN_KEY = 'gameChatOpen';
const WIDE_SCREEN = 1200;
const NO_OPTION_SETTINGS = {};

const isWideScreen = () => window.innerWidth >= WIDE_SCREEN;
const chatChoice = () => localStorage.getItem(CHAT_OPEN_KEY) !== 'false';
const chatOpenAtWidth = (wide, followsWidth) => (wide || !followsWidth) && chatChoice();

const GameBoard = () => {
    const dispatch = useDispatch();
    const navigate = useNavigate();

    const optionSettings =
        useSelector((state) => state.account.user.settings.optionSettings) || NO_OPTION_SETTINGS;
    const currentGame = useSelector((state) => state.lobby.currentGame);
    // The compact layout is the default; the full layout (piles and the opponent's hand on the
    // board) is a setting, fullLayout. Chimera and Dragonborn games are always compact.
    const compactLayout =
        !!currentGame?.isChimera || !!currentGame?.isDragonborn || !optionSettings.fullLayout;
    // On a narrow window the chat joins the prompt's column in right mode, and closes in left
    // mode (see CHAT_OPEN_KEY).
    const chatJoinsPrompt = compactLayout && !optionSettings.leftMode;
    const chatFollowsWidth = compactLayout && !!optionSettings.leftMode;
    const [wideScreen, setWideScreen] = useState(isWideScreen);
    const [showChatLog, setShowChatLog] = useState(() =>
        chatOpenAtWidth(isWideScreen(), chatFollowsWidth)
    );
    // The last message id seen with the chat open, to count what's arrived since.
    const [chatSeenTo, setChatSeenTo] = useState(0);
    const [showDiceHistory, setShowDiceHistory] = useState(false);
    const [showManualCommands, setShowManualCommands] = useState(false);
    const [showDeckNotes, setShowDeckNotes] = useState(false);
    const [showWinSplash, setShowWinSplash] = useState(true);
    const [showModal, setShowModal] = useState(false);

    const cardSizeSetting = useSelector((state) => state.account.user.settings.cardSize);
    // With the 'auto' card size, the board's space decides the size (see cardSizes.mjs).
    const [boardElement, setBoardElement] = useState(null);
    const boardSpace = useElementSize(boardElement, cardSizeSetting === AUTO_CARD_SIZE);
    const fittedCardSize = useRef('normal');
    const cardToZoom = useSelector((state) => state.zoom.card);
    const zoomSticky = useSelector((state) => state.zoom.sticky);

    const cards = useSelector((state) => state.cards.cards);
    const noCardZoom = optionSettings.noCardZoom;
    const authUser = useSelector((state) => state.auth.user);
    const user = useSelector((state) => state.account.user);

    // Stop phones sleeping while a game is in progress.
    const gameInProgress = !!currentGame?.started && !currentGame?.winner;
    useEffect(() => {
        if (gameInProgress) {
            return keepScreenOn(navigator, document);
        }
    }, [gameInProgress]);

    // Only crossing between wide and narrow changes the chat, so resizing within either keeps
    // what the player chose.
    useEffect(() => {
        let wide = isWideScreen();
        const onResize = () => {
            if (isWideScreen() !== wide) {
                wide = !wide;
                setWideScreen(wide);
                if (chatFollowsWidth) {
                    setShowChatLog(chatOpenAtWidth(wide, chatFollowsWidth));
                }
            }
        };

        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, [chatFollowsWidth]);

    const messages = currentGame?.messages || [];
    const lastMessageId = messages.length ? messages[messages.length - 1].mid : 0;
    useEffect(() => {
        if (showChatLog) {
            setChatSeenTo(lastMessageId);
        }
    }, [showChatLog, lastMessageId]);

    const unreadChat = showChatLog
        ? []
        : messages.filter((m) => m.chatFrom && m.chatFrom !== user?.username && m.mid > chatSeenTo);

    const onMouseOver = (card) => {
        if (!noCardZoom) {
            if (!(cardToZoom && zoomSticky)) {
                dispatch(zoomCard(card));
            }
        }
    };

    const onMouseOut = () => {
        if (!noCardZoom && !zoomSticky) {
            dispatch(clearZoom());
        }
    };

    const onCardClick = (card, source) => {
        if (manualMode && (source === 'play area' || source === 'spellboard')) {
            if (!thisPlayer.inspectionCard) {
                dispatch(sendGameMessage('inspectCard', card.uuid));
            } else {
                dispatch(sendGameMessage('closeInspector'));
            }
        }
        // } else {
        dispatch(sendGameMessage('cardClicked', card.uuid));
        // }
    };

    const onCardAltClick = (card) => {
        dispatch(sendGameMessage('cardAltClicked', card.uuid));
    };

    const onDieClick = (die) => {
        dispatch(sendGameMessage('dieClicked', die.uuid));
    };

    const sendChatMessage = (message) => {
        dispatch(sendGameMessage('chat', message));
    };

    const sendPlayerTyping = (arg) => {
        dispatch(sendTypingMessage(arg));
    };

    const onShuffleClick = () => {
        dispatch(sendGameMessage('shuffleDeck'));
    };

    const onPileClick = (source) => {
        dispatch(sendGameMessage('pileClicked', source));
    };

    const onDragDrop = (card, source, target) => {
        dispatch(sendGameMessage('drop', card.uuid, source, target));
    };

    const onCommand = (command, arg, uuid, method) => {
        let commandArg = arg;
        dispatch(sendGameMessage(command, commandArg, uuid, method));
    };

    const onMenuItemClick = (card, menuItem) => {
        dispatch(sendGameMessage('menuItemClick', card.uuid, menuItem));
    };

    const onOptionSettingToggle = (option, value) => {
        dispatch(sendGameMessage('toggleOptionSetting', option, value));
    };

    const onTimerExpired = (uuid) => {
        dispatch(sendGameMessage('menuButton', null, uuid, 'pass'));
    };

    const onClockZero = () => {
        dispatch(sendGameMessage('clockZero'));
    };

    const onMuteClick = () => {
        dispatch(sendGameMessage('toggleMuteSpectators'));
    };

    const onSettingsClick = () => {
        setShowModal(true);
    };

    const onMessagesClick = (event) => {
        event?.preventDefault();
        localStorage.setItem(CHAT_OPEN_KEY, String(!showChatLog));
        setShowChatLog(!showChatLog);
    };

    const onDiceHistoryClick = () => {
        setShowDiceHistory(!showDiceHistory);
    };

    const onManualModeClick = (event) => {
        event.preventDefault();
        dispatch(sendGameMessage('toggleManualMode'));
    };

    const onManualCommandsClick = () => {
        setShowManualCommands(!showManualCommands);
    };

    const onDeckNotesClick = () => {
        setShowDeckNotes(!showDeckNotes);
    };

    const onWinSplashCloseClick = () => {
        setShowWinSplash(!showWinSplash);
    };

    const defaultPlayerInfo = (source) => {
        let player = Object.assign({}, placeholderPlayer, source);
        player.cardPiles = Object.assign({}, placeholderPlayer.cardPiles, player.cardPiles);
        player.dice = Object.assign([], placeholderPlayer.dice, player.dice);
        return player;
    };

    // A player's dice in a row of their own, next to their Phoenixborn row, so the rows with cards
    // stay narrow on small screens (see opponentDiceRow and ownDiceRow). Otherwise they're in the
    // hand row, or in compact layout (no hand row for the opponent) the Phoenixborn row. Both rows
    // are in a home-row-group, which makes the dice row as wide as the Phoenixborn row.
    const renderDiceRow = (player, side) => (
        <div className={classNames('player-home-row', { 'our-side': side === 'bottom' })}>
            <div className='player-home-row-container pb-1'>
                <DicePanel
                    dice={player.dice}
                    onDieClick={onDieClick}
                    onMenuItemClick={onMenuItemClick}
                    onMouseOut={onMouseOut}
                    onMouseOver={onMouseOver}
                    side={side}
                    strip
                />
            </div>
        </div>
    );

    const getPlayerRows = (otherPlayer, compactLayout, leftMode, cardSize, spectating) => {
        return (
            <>
                {!compactLayout && (
                    <div className='player-home-row'>
                        <PlayerRow
                            active={otherPlayer.activePlayer}
                            archives={otherPlayer.cardPiles.archives}
                            cardSize={cardSize}
                            isMe={false}
                            hand={otherPlayer.cardPiles.hand}
                            leftMode={leftMode}
                            manualMode={currentGame.manualMode}
                            onCardClick={onCardClick}
                            onDieClick={onDieClick}
                            onMouseOut={onMouseOut}
                            onMouseOver={onMouseOver}
                            side='top'
                            dice={otherPlayer.dice}
                            purgedPile={otherPlayer.cardPiles.purged}
                            showDice={!opponentDiceRow}
                        />
                    </div>
                )}

                <div className='home-row-group'>
                    {opponentDiceRow && renderDiceRow(otherPlayer, 'top')}
                    <div className='player-home-row'>
                        <PlayerPBRow
                            active={otherPlayer.activePlayer}
                            cardSize={cardSize}
                            discard={otherPlayer.cardPiles.discard}
                            drawDeck={otherPlayer.cardPiles.deck}
                            isMe={false}
                            leftMode={leftMode}
                            manualMode={currentGame.manualMode}
                            numDeckCards={otherPlayer.numDeckCards}
                            onCardClick={onCardClick}
                            onDieClick={onDieClick}
                            onMouseOver={onMouseOver}
                            onMouseOut={onMouseOut}
                            onMenuItemClick={currentGame.isDragonborn && onMenuItemClick}
                            player={otherPlayer}
                            // Desrya's conjured reaction spells, until they go back to her
                            // conjurations. The hand row, not shown in compact layout, has
                            // all of the removed pile
                            setAside={
                                compactLayout
                                    ? otherPlayer.cardPiles.purged.filter(
                                          (card) => card.type === 'Conjured Reaction Spell'
                                      )
                                    : []
                            }
                            showDeckPile={!compactLayout}
                            showDice={compactLayout && !opponentDiceRow}
                            side='top'
                            spells={otherPlayer.cardPiles.spells}
                            spectating={spectating}
                            phoenixborn={otherPlayer.phoenixborn}
                        />
                    </div>
                </div>
            </>
        );
    };

    const getChimeraRow = (otherPlayer, compactLayout, leftMode, cardSize, spectating) => {
        return (
            <div className='player-home-row'>
                <ChimeraRow
                    cardSize={cardSize}
                    dice={otherPlayer.dice}
                    onDieClick={onDieClick}
                    discard={otherPlayer.cardPiles.discard}
                    drawDeck={otherPlayer.cardPiles.deck}
                    isMe={false}
                    manualMode={currentGame.manualMode}
                    numDeckCards={otherPlayer.numDeckCards}
                    onCardClick={onCardClick}
                    onMenuItemClick={onMenuItemClick}
                    onMouseOver={onMouseOver}
                    onMouseOut={onMouseOut}
                    player={otherPlayer}
                    side='top'
                    spells={otherPlayer.cardPiles.spells}
                    spectating={spectating}
                    phoenixborn={otherPlayer.phoenixborn}
                />
            </div>
        );
    };

    const showBatlleZone =
        currentGame.attack && currentGame.attack.battles && !!currentGame.attack.battles.length;

    const renderBoard = (
        thisPlayer,
        otherPlayer,
        compactLayout,
        leftMode,
        cardSize,
        spectating
    ) => {
        const cardProps = {
            onClick: onCardClick,
            onMouseOut,
            onMouseOver,
            size: cardSize
        };

        return [
            <div key='board-middle' className='board-middle' ref={setBoardElement}>
                {currentGame.isChimera
                    ? getChimeraRow(otherPlayer, compactLayout, leftMode, cardSize, spectating)
                    : getPlayerRows(otherPlayer, compactLayout, leftMode, cardSize, spectating)}

                <div className='board-inner'>
                    {showBatlleZone && (
                        <BattleZone
                            player={thisPlayer}
                            cardsInPlay={otherPlayer.cardPiles.cardsInPlay.concat(
                                thisPlayer.cardPiles.cardsInPlay
                            )}
                            cardProps={cardProps}
                        />
                    )}
                    <div className='play-area'>
                        {/* opponent board */}
                        <PlayerBoard
                            attack={currentGame.attack}
                            cardsInPlay={otherPlayer.cardPiles.cardsInPlay}
                            phoenixborn={otherPlayer.phoenixborn}
                            onCardClick={onCardClick}
                            onDieClick={onDieClick}
                            onMenuItemClick={onMenuItemClick}
                            onMouseOut={onMouseOut}
                            onMouseOver={onMouseOver}
                            rowDirection='reverse'
                            side='top'
                            cardSize={cardSize}
                            playerId={otherPlayer.id}
                            active={otherPlayer.activePlayer}
                        />
                        {/* myboard */}
                        <Droppable
                            onDragDrop={onDragDrop}
                            source='play area'
                            manualMode={currentGame.manualMode}
                        >
                            <PlayerBoard
                                attack={currentGame.attack}
                                cardsInPlay={thisPlayer.cardPiles.cardsInPlay}
                                phoenixborn={thisPlayer.phoenixborn}
                                manualMode={currentGame.manualMode}
                                onCardClick={onCardClick}
                                onDieClick={onDieClick}
                                onMenuItemClick={onMenuItemClick}
                                onMouseOut={onMouseOut}
                                onMouseOver={onMouseOver}
                                rowDirection='default'
                                side='bottom'
                                cardSize={cardSize}
                                playerId={thisPlayer.id}
                                active={thisPlayer.activePlayer}
                            />
                        </Droppable>
                    </div>
                </div>
                <div className='home-row-group'>
                    <div className='player-home-row our-side'>
                        <PlayerPBRow
                            active={thisPlayer.activePlayer}
                            cardSize={cardSize}
                            discard={thisPlayer.cardPiles.discard}
                            drawDeck={thisPlayer.cardPiles.deck}
                            isMe={!spectating}
                            manualMode={currentGame.manualMode}
                            numDeckCards={thisPlayer.numDeckCards}
                            onCardClick={onCardClick}
                            onCardAltClick={onCardAltClick}
                            onDieClick={onDieClick}
                            onMouseOver={onMouseOver}
                            onMouseOut={onMouseOut}
                            onMenuItemClick={onMenuItemClick}
                            player={thisPlayer}
                            showDeckPile={ownPilesOnBoard}
                            showDice={spectating && compactLayout && !ownDiceRow}
                            side='bottom'
                            spells={thisPlayer.cardPiles.spells}
                            spectating={spectating}
                            onPileClick={onPileClick}
                            onShuffleClick={onShuffleClick}
                            onDragDrop={onDragDrop}
                            phoenixborn={thisPlayer.phoenixborn}
                        />
                    </div>
                    {ownDiceRow && renderDiceRow(thisPlayer, 'bottom')}
                </div>
                <div className='player-home-row our-side'>
                    {!(spectating && compactLayout) && (
                        <PlayerRow
                            active={thisPlayer.activePlayer}
                            archives={thisPlayer.cardPiles.archives}
                            cardSize={cardSize}
                            isMe={!spectating}
                            hand={thisPlayer.cardPiles.hand}
                            leftMode={leftMode}
                            manualMode={currentGame.manualMode}
                            onCardClick={onCardClick}
                            onCardAltClick={onCardAltClick}
                            onDragDrop={onDragDrop}
                            onMouseOut={onMouseOut}
                            onMouseOver={onMouseOver}
                            onDieClick={onDieClick}
                            onMenuItemClick={onMenuItemClick}
                            side='bottom'
                            dice={thisPlayer.dice}
                            purgedPile={thisPlayer.cardPiles.purged}
                            showArchives={ownPilesOnBoard}
                            showDice={!ownDiceRow}
                        />
                    )}
                </div>
            </div>
        ];
    };

    if (Object.values(cards).length === 0 || !currentGame?.started) {
        return <div>Waiting for server...</div>;
    }

    if (!authUser) {
        navigate('/');
        return <div>You are not logged in, redirecting...</div>;
    }

    let spectating = !currentGame.players[user.username];
    let thisPlayer = currentGame.players[user.username];
    if (!thisPlayer) {
        thisPlayer = Object.values(currentGame.players)[0];
    }

    if (!thisPlayer) {
        return <div>Waiting for game to have players or close...</div>;
    }

    let otherPlayer = Object.values(currentGame.players).find((player) => {
        return player.name !== thisPlayer.name;
    });

    // Default any missing information
    thisPlayer = defaultPlayerInfo(thisPlayer);
    otherPlayer = defaultPlayerInfo(otherPlayer);

    let boardClass = classNames('game-board', {
        'select-cursor': thisPlayer && thisPlayer.selectCard
    });

    const showAlertSplash = thisPlayer.promptState.showAlert;

    let manualMode = currentGame.manualMode;
    const leftMode = optionSettings?.leftMode;
    // A player's own draw and conjuration piles are on the board in the full layout, and also in
    // Chimera and Dragonborn games (always compact) if they chose the full layout; the opponent's
    // stay in their stats bar there. A spectator sees what the layout gives.
    const ownPilesOnBoard = !compactLayout || (!spectating && !!optionSettings.fullLayout);

    let cardSize = cardSizeSetting || 'normal';
    if (cardSizeSetting === AUTO_CARD_SIZE) {
        // Until the board is measured, keep the size chosen last (normal at first).
        if (boardSpace) {
            fittedCardSize.current = chooseCardSize({
                ...boardSpace,
                layout: {
                    chimera: currentGame.isChimera,
                    compact: compactLayout,
                    spectating,
                    ownPilesOnBoard
                },
                upgradeStacks: [
                    upgradeStack(otherPlayer.cardPiles.cardsInPlay),
                    upgradeStack(thisPlayer.cardPiles.cardsInPlay)
                ],
                spellboards: {
                    top: spellboardSlots(otherPlayer.cardPiles.spells),
                    bottom: spellboardSlots(thisPlayer.cardPiles.spells)
                },
                current: fittedCardSize.current
            });
        }
        cardSize = fittedCardSize.current;
    }

    // The opponent's dice get their own row at small size, and at normal size in compact layout,
    // where they'd otherwise make their Phoenixborn row the widest. A player's own dice stay in
    // their hand row, but a spectator in compact layout sees the bottom player like an opponent.
    const opponentDiceRow = cardSize === 'small' || (cardSize === 'normal' && compactLayout);
    const ownDiceRow = spectating && compactLayout && opponentDiceRow;

    // The chat is a column of its own on the right, except in right mode in the compact layout on
    // a narrow window, where it shares the sidebar's column, above the prompt (and the card log is
    // hidden).
    const chatInSidebar = chatJoinsPrompt && !wideScreen;
    const chatPanel = showChatLog && (
        <div className='gamechat'>
            <GameChat
                key='gamechat'
                messages={currentGame.messages}
                onCardMouseOut={onMouseOut}
                onCardMouseOver={onMouseOver}
                onMuteClick={onMuteClick}
                onSendChat={sendChatMessage}
                onPlayerTyping={sendPlayerTyping}
                muted={spectating && currentGame.muteSpectators}
                muteSpectators={currentGame.muteSpectators}
            />
        </div>
    );

    return (
        <div className={boardClass}>
            {showModal && (
                <GameConfigurationModal
                    optionSettings={thisPlayer.optionSettings}
                    onOptionSettingToggle={onOptionSettingToggle}
                    onClose={() => setShowModal(false)}
                />
            )}
            <div className='stats-top'>
                <PlayerStats
                    stats={otherPlayer.stats}
                    activePlayer={otherPlayer.activePlayer}
                    actions={otherPlayer.actions}
                    compactLayout={compactLayout}
                    showPiles={compactLayout}
                    firstPlayer={otherPlayer.firstPlayer}
                    phoenixborn={otherPlayer.phoenixborn}
                    player={otherPlayer}
                    clockState={otherPlayer.clock}
                    winner={currentGame.winner}
                    onCardClick={onCardClick}
                    onMouseOver={onMouseOver}
                    onMouseOut={onMouseOut}
                    round={currentGame.round}
                    solo={currentGame.solo}
                    survival={currentGame.isSurvival}
                    leftMode={leftMode}
                    showContextItem={!leftMode}
                    side='top'
                    size={cardSize}
                />
            </div>
            <div className='main-window'>
                {leftMode && (
                    <Sidebar
                        thisPlayer={thisPlayer}
                        onCommand={onCommand}
                        onMouseOver={onMouseOver}
                        onMouseOut={onMouseOut}
                        onTimerExpired={onTimerExpired}
                        onClockZero={onClockZero}
                        onSettingsClick={onSettingsClick}
                        onManualModeClick={onManualModeClick}
                        onManualCommandsClick={onManualCommandsClick}
                        leftMode={leftMode}
                        hideContent={showAlertSplash}
                    />
                )}
                {renderBoard(
                    thisPlayer,
                    otherPlayer,
                    compactLayout,
                    leftMode,
                    cardSize,
                    spectating
                )}
                {showWinSplash && currentGame.winner && (
                    <WinLoseSplash game={currentGame} onCloseClick={onWinSplashCloseClick} />
                )}
                {showAlertSplash && (
                    <SplashPlayerPrompt
                        promptState={thisPlayer.promptState}
                        onButtonClick={onCommand}
                        onMouseOver={onMouseOver}
                        onMouseOut={onMouseOut}
                        onTimerExpired={onTimerExpired}
                        // onCloseClick={() => dispatch(sendGameMessage('closeAlert'))}
                    />
                )}

                {!thisPlayer.inspectionCard && cardToZoom && (
                    <CardZoom
                        cardName={cardToZoom ? cardToZoom.name : null}
                        card={cardToZoom}
                        cardSize={cardSize}
                        left={leftMode}
                    />
                )}
                {showManualCommands && (
                    <MovablePanel
                        title='Manual Commands'
                        name='Manual'
                        onCloseClick={onManualCommandsClick}
                        side='bottom'
                    >
                        <div className='panel-body'>
                            <ManualCommands />
                        </div>
                    </MovablePanel>
                )}
                {showDeckNotes && thisPlayer.deckNotes && (
                    <div className='info-panel'>
                        <MovablePanel
                            title='Deck Description'
                            name='Notes'
                            onCloseClick={onDeckNotesClick}
                            side='bottom'
                        >
                            <div className='panel-body'>
                                <DeckNotes notes={thisPlayer.deckNotes} />
                            </div>
                        </MovablePanel>
                    </div>
                )}
                {showDiceHistory && (
                    <div>
                        <DiceHistory
                            firstFive={thisPlayer.firstFive}
                            diceHistory={thisPlayer.diceHistory}
                            onCloseClick={onDiceHistoryClick}
                            side='bottom'
                        />
                    </div>
                )}
                <div className='right-side'>
                    {!leftMode && (
                        <Sidebar
                            thisPlayer={thisPlayer}
                            onCommand={onCommand}
                            onMouseOver={onMouseOver}
                            onMouseOut={onMouseOut}
                            onTimerExpired={onTimerExpired}
                            onClockZero={onClockZero}
                            onSettingsClick={onSettingsClick}
                            onManualModeClick={onManualModeClick}
                            onManualCommandsClick={onManualCommandsClick}
                            leftMode={leftMode}
                            hideContent={showAlertSplash}
                            chat={chatInSidebar ? chatPanel : null}
                        />
                    )}

                    {!showChatLog && (
                        <ChatNotice
                            messages={unreadChat}
                            onOpenChat={onMessagesClick}
                            onCardMouseOver={onMouseOver}
                            onCardMouseOut={onMouseOut}
                        />
                    )}
                    {!chatInSidebar && chatPanel}
                </div>
            </div>
            <div>
                <PlayerStats
                    activePlayer={thisPlayer.activePlayer}
                    actions={thisPlayer.actions}
                    clockState={thisPlayer.clock}
                    compactLayout={compactLayout}
                    showPiles={!ownPilesOnBoard}
                    firstPlayer={thisPlayer.firstPlayer}
                    isMe={!spectating}
                    leftMode={leftMode}
                    manualModeEnabled={manualMode}
                    muteSpectators={currentGame.muteSpectators}
                    onDeckNotesClick={onDeckNotesClick}
                    onDiceHistoryClick={onDiceHistoryClick}
                    onDragDrop={onDragDrop}
                    onManualCommandsClick={onManualCommandsClick}
                    onManualModeClick={onManualModeClick}
                    onCardClick={onCardClick}
                    onCardAltClick={onCardAltClick}
                    onDieClick={onDieClick}
                    onMouseOver={onMouseOver}
                    onMouseOut={onMouseOut}
                    onMenuItemClick={onMenuItemClick}
                    onMessagesClick={onMessagesClick}
                    onPileClick={onPileClick}
                    unreadChat={unreadChat.length}
                    onMuteClick={onMuteClick}
                    onSettingsClick={onSettingsClick}
                    phoenixborn={thisPlayer.phoenixborn}
                    player={thisPlayer}
                    showControls={!spectating && manualMode}
                    showManualMode={!spectating}
                    showContextItem={!leftMode}
                    size={cardSize}
                    stats={thisPlayer.stats}
                    winner={currentGame.winner}
                    side='bottom'
                />
            </div>
        </div>
    );
};

GameBoard.displayName = 'GameBoard';

export default GameBoard;
