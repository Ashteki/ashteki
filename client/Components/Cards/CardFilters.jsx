import React from 'react';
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
import { Form, ToggleButton, ToggleButtonGroup } from 'react-bootstrap';
import { cardTypeFilters, magicFilters } from '../../cardFilter.mjs';
import '../GameBoard/Die.scss';
import './CardFilters.scss';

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

const deckTypes = [
    { value: 'player', label: 'Player cards' },
    { value: 'chimera', label: 'Chimera Cards' },
    { value: 'dragonborn', label: 'Dragonborn Cards' }
];

const capitalise = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * The filter bar for a card browser: search, and for player cards the card type and magic
 * filters. Chimera and Dragonborn cards have no dice and their own card types.
 * @param {object} props
 * @param {{ deckType: string, searchText: string, magics: string[], types: string[] }} props.filter
 * @param {function(object): void} props.onChange called with the new filter
 * @param {boolean} [props.chooseDeckType] show the player / chimera / dragonborn buttons
 * @param {string[]} [props.leaveOutTypes] card type filters not to offer
 * @param {React.ReactNode} [props.afterTypes] more filters, shown after the card type buttons
 */
function CardFilters({ filter, onChange, chooseDeckType, leaveOutTypes = [], afterTypes }) {
    const set = (field) => (value) => onChange({ ...filter, [field]: value });
    const typeFilters = cardTypeFilters.filter((f) => !leaveOutTypes.includes(f.value));

    return (
        <div className='cards-filter'>
            {chooseDeckType && (
                <ToggleButtonGroup name='deck-type' type='radio' value={filter.deckType}>
                    {deckTypes.map((t) => (
                        <ToggleButton
                            key={t.value}
                            id={`deck-type-${t.value}`}
                            value={t.value}
                            onChange={() => set('deckType')(t.value)}
                            className='mini def'
                        >
                            {t.label}
                        </ToggleButton>
                    ))}
                </ToggleButtonGroup>
            )}

            <Form.Control
                id='search'
                type='text'
                placeholder='Search...'
                value={filter.searchText}
                onChange={(e) => set('searchText')(e.target.value)}
            />
            {filter.deckType !== 'player' && afterTypes}
            {filter.deckType === 'player' && (
                <>
                    <ToggleButtonGroup
                        type='checkbox'
                        value={filter.types}
                        onChange={set('types')}
                        aria-label='Card type'
                    >
                        {typeFilters.map((f) => (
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
                    {afterTypes}
                    <ToggleButtonGroup
                        type='checkbox'
                        value={filter.magics}
                        onChange={set('magics')}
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
                                <span className={`die-filter ${magic === 'basic' ? 'any' : magic}`}>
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
    );
}

/** A filter that shows everything of a deck type. */
export const emptyFilter = (deckType = 'player') => ({
    deckType,
    searchText: '',
    magics: [],
    types: []
});

/**
 * The filter to pass to filterCards: the type and magic filters only apply to player cards.
 */
export const activeFilter = (filter) =>
    filter.deckType === 'player' ? filter : { ...filter, magics: [], types: [] };

export default CardFilters;
