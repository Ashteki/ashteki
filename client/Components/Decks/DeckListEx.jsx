import { faClone, faLink, faLock, faPlay } from '@fortawesome/free-solid-svg-icons';
import { faFileLines } from '@fortawesome/free-regular-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import classNames from 'classnames';
import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { duplicateDeck, selectDeck, setPlayDeck } from '../../redux/actions';
import { PatreonStatus } from '../../types';
import DeckDice from './DeckDice';
import './DeckListEx.scss';
import CardListText from './CardListText';
import { Button } from 'react-bootstrap';
import Zoomable from './Zoomable';
import { Link, useNavigate } from 'react-router-dom';

// Precon or published decks with their cards listed, for a logged-in user to play or clone. For decks that have a page of their own, getHref(deck) makes the
// name a link to it, instead of a click selecting the deck. getDetails(deck) is a line of text under
// the dice, renderButtons(deck) goes between the Play and Clone buttons, and cloneAction(deck) is the
// action that copies the deck to the user's decks.
const DeckListEx = ({
    decks,
    onDeckSelected,
    showWinRate,
    allowInvalidSelection,
    getHref,
    getDetails,
    renderButtons,
    cloneAction = duplicateDeck
}) => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const user = useSelector((state) => state.account.user);
    const allowPremium = user?.patreon === PatreonStatus.Pledged || user?.permissions?.isSupporter;
    const isPlaying = useSelector((state) => !!state.lobby.currentGame?.started);
    const [magicHover, setMagicHover] = useState('');
    // the ids of the decks whose description is open
    const [openNotes, setOpenNotes] = useState([]);

    // a published deck has a shareId and no _id
    const getId = (deck) => deck.shareId || deck._id;
    const toggleNotes = (event, deck) => {
        event.stopPropagation();
        const id = getId(deck);
        setOpenNotes((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]));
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

    const doPlay = (event, deck) => {
        event.stopPropagation();
        dispatch(
            setPlayDeck({
                id: getId(deck),
                name: deck.name || 'Unnamed deck',
                preconGroup: deck.groupName
            })
        );
        navigate('/play');
    };

    const doClone = async (event, deck) => {
        event.stopPropagation();
        const response = await dispatch(cloneAction(deck));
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
                const canUse = user && (!d.premium || allowPremium);
                const combinedCards = d.cards.concat(d.conjurations);

                const cardClasses = classNames('decklistex-entry', 'card', {
                    // 'selected-deck': isSelected,
                    invalid: d.status && !d.status.legalToPlay
                });
                return (
                    <div key={getId(d)} className={cardClasses}>
                        <div
                            className='decklistex-header card-header'
                            onClick={getHref ? undefined : (event) => doClick(event, d)}
                        >
                            <div className='decklistex-pb'>
                                <Zoomable card={d?.phoenixborn[0]?.card}>
                                    <div className={`decklist-entry-image ${idClass}`}>
                                        <span className='visually-hidden'>
                                            {d.phoenixborn[0].card.name}
                                        </span>
                                    </div>
                                </Zoomable>
                                <div className='decklistex-buttons'>
                                    {canUse && !isPlaying && d.status?.legalToPlay && (
                                        <Button
                                            variant='success'
                                            size='sm'
                                            onClick={(event) => doPlay(event, d)}
                                        >
                                            <FontAwesomeIcon icon={faPlay} /> Play this deck
                                        </Button>
                                    )}
                                    {renderButtons?.(d)}
                                    {canUse && (
                                        <Button
                                            size='sm'
                                            title='Copy this deck to your decks and edit it'
                                            onClick={(event) => doClone(event, d)}
                                        >
                                            <FontAwesomeIcon icon={faClone} /> Clone
                                        </Button>
                                    )}
                                </div>
                            </div>
                            <div className='decklistex-header-content'>
                                <div className='decklistex-info'>
                                    {getHref ? (
                                        <Link className='deck-title' to={getHref(d)}>
                                            {d.name || 'Unnamed deck'}
                                        </Link>
                                    ) : (
                                        <button className='decklist-title deck-title' tabIndex={0}>
                                            {d.name}
                                        </button>
                                    )}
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
                                    {getDetails && <div className='win-rate'>{getDetails(d)}</div>}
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
                                    <Button onClick={(event) => toggleNotes(event, d)}>
                                        <FontAwesomeIcon icon={faFileLines} /> Description...
                                    </Button>
                                )}
                                {d.notes && openNotes.includes(getId(d)) && (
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
