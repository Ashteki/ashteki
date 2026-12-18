import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faLink } from '@fortawesome/free-solid-svg-icons';
import classNames from 'classnames';
import Zoomable from './Zoomable';
import { groupDeckCards } from './groupDeckCards.mjs';

const CardListText = ({ deckCards, highlight }) => {
    const usesHighlightMagic = (card) => {
        return card.card.dice?.includes(highlight) || card.card.altDice?.includes(highlight);
    };

    const getCardsToRender = () => {
        let cardsToRender = [];

        for (const group of groupDeckCards(deckCards)) {
            let cards = [];

            group.cards.forEach((card) => {
                let chainedIcon = null;
                if (card.card.isChained) {
                    chainedIcon = (
                        <FontAwesomeIcon icon={faLink} title='This card is on the chained list' />
                    );
                }
                const linkClasses = classNames('card-link', {
                    unique: card.phoenixborn,
                    highlight: usesHighlightMagic(card),
                    ff: card.ff
                });
                const countClass =
                    card.count > 3 && !card.card?.type?.includes('Conjur') ? 'invalidCount' : '';

                cards.push(
                    <div className='card-list-text' key={'text-' + card.id}>
                        <span className={countClass}>{card.count + 'x '}</span>
                        {card.card.name ? (
                            <Zoomable card={card.card}>
                                <span className={linkClasses}>{card.card.name}</span>
                            </Zoomable>
                        ) : (
                            <span className='card-link'>{card.id}</span>
                        )}
                        &nbsp;
                        {chainedIcon}
                    </div>
                );
            });

            cardsToRender.push(
                <div className='cards-no-break' key={group.name}>
                    <div className='card-group-title'>{group.name + ' (' + group.count + ')'}</div>
                    <div className='deck-card-group'>{cards}</div>
                </div>
            );
        }

        return cardsToRender;
    };

    return <div className='cards card-groups'>{getCardsToRender(deckCards)}</div>;
};

export default CardListText;
