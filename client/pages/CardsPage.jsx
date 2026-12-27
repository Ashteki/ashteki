import React, { useState } from 'react';
import { useSelector } from 'react-redux';
import './CardsPage.scss';
import CardGallery from '../Components/Profile/CardGallery';
import CardFilters, { activeFilter, emptyFilter } from '../Components/Cards/CardFilters.jsx';
import { filterCards } from '../cardFilter.mjs';
import { canSeeRestricted } from '../deckAccess.mjs';

const CardsPage = () => {
    const allCards = useSelector((state) => state.cards.cards);
    const user = useSelector((state) => state.account.user);
    const [filter, setFilter] = useState(() => emptyFilter());
    const cardList = filterCards(Object.values(allCards), {
        ...activeFilter(filter),
        includeRestricted: canSeeRestricted(user)
    });

    return (
        <div className='full-height'>
            <div className='lobby-card'>
                <CardFilters filter={filter} onChange={setFilter} chooseDeckType />
                <div className='card-browser'>
                    <CardGallery cards={cardList} />
                </div>
            </div>
        </div>
    );
};

CardsPage.displayName = 'Decks';

export default CardsPage;
