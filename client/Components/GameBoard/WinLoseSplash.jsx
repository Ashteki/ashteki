import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import { clearGameReplay, saveDeck, sendGameMessage } from '../../redux/actions';
import Panel from '../Site/Panel';
import LikeDeckButton from '../Decks/LikeDeckButton';
import CardImage from './CardImage';
import cardsLogo from '../../assets/img/ShowHandIcon.png';

import './WinLoseSplash.scss';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faDice, faDroplet } from '@fortawesome/free-solid-svg-icons';

const WinLoseSplash = ({ game, onCloseClick }) => {
    const dispatch = useDispatch();
    const username = useSelector((state) => state.account.user?.username);
    const [copyState, setCopyState] = useState('none');
    // a published deck, which the player may want to keep now they have played it
    const myDeck = !game.isReplay && username ? game.players[username]?.deckData : undefined;

    const onCopyClick = async () => {
        setCopyState('copying');
        const { shareId } = myDeck;
        const response = await dispatch(saveDeck({ ...myDeck, _id: undefined }, { shareId }));
        setCopyState(response ? 'copied' : 'none');
        if (response) {
            toast.success(`Copied ${myDeck.name} to your decks`);
        } else {
            toast.error('The deck could not be copied');
        }
    };

    const onLeaveClick = () => {
        if (game.isReplay) {
            dispatch(clearGameReplay());
            return;
        }

        dispatch(sendGameMessage('leavegame'));
        // dispatch(closeGameSocket());
    };

    let loser = null;
    let winner = null;

    for (const player in game.players) {
        const p = game.players[player];
        if (p.name === game.winner) {
            winner = p;
        } else {
            loser = p;
        }
    }

    const headerMessage = winner?.name + ' ' + 'wins!';
    const card = winner?.phoenixborn;
    // const winner = game.players[game.winner];
    return (
        <Panel title='Game Over' cardClass={`splash`} onCloseClick={onCloseClick}>
            <CardImage card={card} />
            <div className='central'>
                <h2>{headerMessage}</h2>
                <div className='splash-stats-box-columns'>
                    <div className='stat-column'>
                        <div className={`decklist-entry-image ${winner.phoenixborn.id}`} />
                        <div className='stat'>{winner.totalDiceSpend}</div>
                        <div className='stat'>{winner.totalCardsPlayed}</div>
                        <div className='stat'>{winner.phoenixborn.damage}</div>
                    </div>
                    <div className='stat-column'>
                        <div className='stat-vs'>Vs</div>
                        <div className='stat'>
                            <FontAwesomeIcon
                                icon={faDice}
                                className='stat-icon'
                                title='Dice spent'
                            />
                        </div>
                        <div className='stat'>
                            <img
                                src={cardsLogo}
                                className='stat-icon cards-icon'
                                title='Cards played'
                            />
                        </div>
                        <div className='stat'>
                            <FontAwesomeIcon
                                icon={faDroplet}
                                className='blood-stat-icon'
                                title='Final Wounds'
                            />
                        </div>
                    </div>
                    <div className='stat-column'>
                        <div className={`decklist-entry-image ${loser.phoenixborn.id}`} />
                        <div className='stat'>{loser.totalDiceSpend}</div>
                        <div className='stat'>{loser.totalCardsPlayed}</div>
                        <div className='stat'>{loser.phoenixborn.damage}</div>
                    </div>
                </div>
                <div className='buttonDiv'>
                    {myDeck?.shareId && (
                        <LikeDeckButton
                            shareId={myDeck.shareId}
                            className='btn game-btn splash-button btn-default'
                        />
                    )}
                    {myDeck?.shareId && (
                        <button
                            onClick={onCopyClick}
                            disabled={copyState !== 'none'}
                            className='btn game-btn splash-button btn-default'
                        >
                            {copyState === 'copied' ? 'Deck Copied' : 'Copy Deck'}
                        </button>
                    )}
                    <button
                        onClick={onLeaveClick}
                        className='btn game-btn splash-button btn-default'
                    >
                        Leave Game
                    </button>
                    <button
                        onClick={onCloseClick}
                        className='btn game-btn splash-button btn-primary'
                    >
                        Close
                    </button>
                </div>
            </div>
        </Panel>
    );
};

export default WinLoseSplash;
