import { faLink, faLock } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import classNames from 'classnames';
import React from 'react';
import { shallowEqual, useDispatch, useSelector } from 'react-redux';
import { selectDeck } from '../../redux/actions';
import { PatreonStatus } from '../../types';
import DeckDice from './DeckDice';
import { DeckTagLabels } from './DeckTags.jsx';
import './DeckList.scss';

const DeckList = ({ decks, onDeckSelected, showWinRate, allowInvalidSelection }) => {
    const user = useSelector((state) => state.account.user);
    const allowPremium = user?.patreon === PatreonStatus.Pledged || user?.permissions?.isSupporter;

    const { selectedDeck } = useSelector(
        (state) => ({
            selectedDeck: state.cards.selectedDeck
        }),
        shallowEqual
    );

    const dispatch = useDispatch();

    const doClick = (event, deck) => {
        if (!allowInvalidSelection && deck.status && !deck.status.legalToPlay) {
            return;
        }

        dispatch(selectDeck(deck));
        (!deck.premium || allowPremium) && onDeckSelected && onDeckSelected(deck);
    };

    return (
        <div className='deck-list'>
            {decks.map((d, index) => {
                const idClass = d.listClass || d.phoenixborn[0].id;
                const hasChained = d.cards.some((c) => c.card.isChained);
                const icon = hasChained ? (
                    <FontAwesomeIcon icon={faLink} title='This deck contains chained cards' />
                ) : null;
                const dice = d.mode !== 'chimera' && <DeckDice deck={d} />;
                const isSelected = selectedDeck?._id === d._id;
                const cardClasses = classNames('decklist-card', 'card', {
                    'selected-deck': isSelected,
                    invalid: d.status && !d.status.legalToPlay
                });
                return (
                    <div key={d.id} className={cardClasses}>
                        <div
                            className='decklist-accordion-header card-header'
                            onClick={(event) => doClick(event, d)}
                        >
                            <div
                                className={`decklist-entry-image ${idClass}`}
                                title={d.phoenixborn[0].card.name}
                            >
                                <span className='visually-hidden'>
                                    {d.phoenixborn[0].card.name}
                                </span>
                            </div>
                            <div className='decklist-entry'>
                                {/* <div className={`decklist-entry-image ${row.phoenixborn[0].id}`}></div> */}
                                <div>
                                    <button className='decklist-title' tabIndex={0}>
                                        {d.name}
                                    </button>
                                    &nbsp;
                                    {icon}
                                    <br />
                                    {dice}
                                    <DeckTagLabels tags={d.tags} />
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
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
};

DeckList.displayName = 'DeckList';
export default DeckList;
