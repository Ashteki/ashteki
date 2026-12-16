import { faClone, faLink, faLock } from '@fortawesome/free-solid-svg-icons';
import { faFileLines } from '@fortawesome/free-regular-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import classNames from 'classnames';
import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { duplicateDeck, selectDeck } from '../../redux/actions';
import { PatreonStatus } from '../../types';
import DeckDice from './DeckDice';
import './DeckListEx.scss';
import CardListText from './CardListText';
import { Button } from 'react-bootstrap';
import Zoomable from './Zoomable';
import { useNavigate } from 'react-router-dom';

const DeckListEx = ({ decks, onDeckSelected, showWinRate, allowInvalidSelection }) => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const user = useSelector((state) => state.account.user);
    const allowPremium = user?.patreon === PatreonStatus.Pledged || user?.permissions?.isSupporter;
    const [magicHover, setMagicHover] = useState('');
    const [notesState] = useState(new Set());

    const toggleNotes = (deckId) => {
        if (notesState.has(deckId)) {
            notesState.delete(deckId);
        } else {
            notesState.add(deckId);
        }
    };
    const onDieHover = (die) => {
        // highlight cards with dice type
        setMagicHover(die.magic);
    };
    const doClick = (event, deck) => {
        if (!allowInvalidSelection && deck.status && !deck.status.legalToPlay) {
            return;
        }

        dispatch(selectDeck(deck));
        (!deck.premium || allowPremium) && onDeckSelected && onDeckSelected(deck);
    };

    const doClone = async (event, deck) => {
        event.stopPropagation();
        const response = await dispatch(duplicateDeck(deck));
        if (response?.deck?._id) {
            navigate(`/decks/edit?deckId=${encodeURIComponent(response.deck._id)}`);
        }
    };

    return (
        <div className='deck-list-ex'>
            {decks.map((d, index) => {
                const idClass = d.listClass || d.phoenixborn[0].id;
                const hasChained = d.cards.some((c) => c.card.isChained);
                const icon = hasChained ? (
                    <FontAwesomeIcon icon={faLink} title='This deck contains chained cards' />
                ) : null;
                const combinedCards = d.cards.concat(d.conjurations);

                const cardClasses = classNames('decklistex-entry', 'card', {
                    // 'selected-deck': isSelected,
                    invalid: d.status && !d.status.legalToPlay
                });
                return (
                    <div key={d.id} className={cardClasses}>
                        <div
                            className='decklistex-header card-header'
                            onClick={(event) => doClick(event, d)}
                        >
                            <div className='decklistex-pb'>
                                <Zoomable card={d?.phoenixborn[0]?.card}>
                                    <div className={`decklist-entry-image ${idClass}`}>
                                        <span className='visually-hidden'>
                                            {d.phoenixborn[0].card.name}
                                        </span>
                                    </div>
                                </Zoomable>
                                {user && (!d.premium || allowPremium) && (
                                    <Button
                                        className='def decklistex-clone'
                                        size='sm'
                                        title='Copy this deck to your decks and edit it'
                                        onClick={(event) => doClone(event, d)}
                                    >
                                        <FontAwesomeIcon icon={faClone} /> Clone
                                    </Button>
                                )}
                            </div>
                            <div className='decklistex-header-content'>
                                <div>
                                    <button className='decklist-title deck-title' tabIndex={0}>
                                        {d.name}
                                    </button>
                                    &nbsp;
                                    <span className='deck-pb-name'>
                                        <Zoomable card={d?.phoenixborn[0]?.card}>
                                            {d?.phoenixborn[0]?.card?.name}
                                        </Zoomable>
                                    </span>
                                    &nbsp;
                                    {icon}
                                    <br />
                                    {d.mode !== 'chimera' && (
                                        <DeckDice deck={d} onDieHover={onDieHover} size='med' />
                                    )}
                                    {d.premium && !allowPremium && (
                                        <div className='premium-lozenge'>
                                            <FontAwesomeIcon icon={faLock} />
                                            &nbsp;Premium
                                        </div>
                                    )}
                                    {showWinRate && (
                                        <div className='win-rate'>
                                            Win rate: {d.winRate}%&nbsp;(of {d.played})
                                        </div>
                                    )}
                                </div>
                                <div className='decklistex-body'>
                                    <CardListText
                                        deckCards={combinedCards}
                                        highlight={magicHover}
                                    />
                                </div>
                                {d.notes && (
                                    <Button onClick={() => toggleNotes(d._id)} className='def'>
                                        <FontAwesomeIcon icon={faFileLines} /> Notes...
                                    </Button>
                                )}
                                {notesState.has(d._id) && (
                                    <div className='deck-card-group deck-notes'>{d.notes}</div>
                                )}
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
};

DeckListEx.displayName = 'DeckList';
export default DeckListEx;
