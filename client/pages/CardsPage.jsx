import React, { useState } from 'react';
import { useSelector } from 'react-redux';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faBolt,
    faBookOpen,
    faRecycle,
    faShieldHalved,
    faUsers,
    faWandMagicSparkles
} from '@fortawesome/free-solid-svg-icons';
import { faClone } from '@fortawesome/free-regular-svg-icons';
import './CardsPage.scss';
import '../Components/GameBoard/Die.scss';
import CardGallery from '../Components/Profile/CardGallery';
import { Form, ToggleButton, ToggleButtonGroup } from 'react-bootstrap';
import { cardTypeFilters, filterCards, magicFilters } from '../cardFilter.mjs';

// The icons ashes.live uses for card types, with free stand-ins for its Font Awesome Pro ones
// (fa-sparkles and fa-book-spells)
const cardTypeIcons = {
    Ally: faUsers,
    'Action Spell': faWandMagicSparkles,
    'Reaction Spell': faBolt,
    'Alteration Spell': faClone,
    'Ready Spell': faBookOpen,
    Conjuration: faRecycle,
    Phoenixborn: faShieldHalved
};

const capitalise = (text) => text.charAt(0).toUpperCase() + text.slice(1);

const CardsPage = () => {
    const allCards = useSelector((state) => state.cards.cards);
    const [deckType, setDeckType] = useState('player');
    const [searchText, setSearchText] = useState('');
    const [magics, setMagics] = useState([]);
    const [types, setTypes] = useState([]);
    // Chimera and Dragonborn cards have no dice and their own card types
    const showFilters = deckType === 'player';
    const cardList = filterCards(Object.values(allCards), {
        deckType,
        searchText,
        magics: showFilters ? magics : [],
        types: showFilters ? types : []
    });

    return (
        <div className='full-height'>
            <div className='lobby-card'>
                <div className='cards-filter'>
                    <ToggleButtonGroup name='radio' value={deckType}>
                        <ToggleButton
                            key={'rad-0'}
                            id={`radio-0`}
                            type='radio'
                            value='player'
                            onChange={() => setDeckType('player')}
                            className='mini def'
                        >
                            Player cards
                        </ToggleButton>
                        <ToggleButton
                            key={'rad-1'}
                            id={`radio-1`}
                            type='radio'
                            value='chimera'
                            onChange={() => setDeckType('chimera')}
                            className='mini def'
                        >
                            Chimera Cards
                        </ToggleButton>
                        <ToggleButton
                            key={'rad-2'}
                            id={`radio-2`}
                            type='radio'
                            value='dragonborn'
                            onChange={() => setDeckType('dragonborn')}
                            className='mini def'
                        >
                            Dragonborn Cards
                        </ToggleButton>
                    </ToggleButtonGroup>

                    <Form.Control
                        id='search'
                        type='text'
                        placeholder='Search...'
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                    />
                    {showFilters && (
                        <>
                            <ToggleButtonGroup
                                type='checkbox'
                                value={types}
                                onChange={setTypes}
                                aria-label='Card type'
                            >
                                {cardTypeFilters.map((f) => (
                                    <ToggleButton
                                        key={f.value}
                                        id={`type-${f.value}`}
                                        value={f.value}
                                        className='mini def icon-filter'
                                        title={f.label}
                                    >
                                        <FontAwesomeIcon icon={cardTypeIcons[f.value]} />
                                        <span className='visually-hidden'>{f.label}</span>
                                    </ToggleButton>
                                ))}
                            </ToggleButtonGroup>
                            <ToggleButtonGroup
                                type='checkbox'
                                value={magics}
                                onChange={setMagics}
                                aria-label='Magic'
                                className='magic-filter'
                            >
                                {magicFilters.map((magic) => (
                                    <ToggleButton
                                        key={magic}
                                        id={`magic-${magic}`}
                                        value={magic}
                                        className='mini def icon-filter'
                                        title={capitalise(magic)}
                                    >
                                        <span
                                            className={`die-filter ${
                                                magic === 'basic' ? 'any' : magic
                                            }`}
                                        >
                                            <span
                                                className={
                                                    magic === 'basic'
                                                        ? 'phg-basic-magic'
                                                        : `phg-${magic}-power`
                                                }
                                            />
                                        </span>
                                        <span className='visually-hidden'>{capitalise(magic)}</span>
                                    </ToggleButton>
                                ))}
                            </ToggleButtonGroup>
                        </>
                    )}
                </div>
                <div className='card-browser'>
                    <CardGallery cards={cardList} />
                </div>
            </div>
        </div>
    );
};

CardsPage.displayName = 'Decks';

export default CardsPage;
