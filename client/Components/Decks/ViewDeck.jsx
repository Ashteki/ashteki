import React, { useState } from 'react';
import DeckSummary from './DeckSummary';
import { deleteDeck, clearApiStatus, duplicateDeck, loadDeckTags } from '../../redux/actions';
import { useDispatch, useSelector } from 'react-redux';
import ApiStatus from '../Site/ApiStatus';
import { Decks } from '../../redux/types';
import './ViewDeck.scss';
import DeckHeader from './DeckHeader';
import { useNavigate } from 'react-router-dom';

/**
 * @typedef ViewDeckProps
 * @property {import('./DeckList').Deck} deck The currently selected deck
 */

/**
 * @param {ViewDeckProps} props
 */
const ViewDeck = ({ deck, editMode, allowEdit, onDuplicate }) => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const [magicHover, setMagicHover] = useState('');
    const onDieHover = (die) => {
        // highlight cards with dice type
        setMagicHover(die.magic);
    };
    // deleting or copying a deck changes the counts on the tag chips
    const handleDeleteClick = async () => {
        if (confirm('Are you sure you want to delete this deck?')) {
            await dispatch(deleteDeck(deck));
            dispatch(loadDeckTags());
        }
    };
    const handleEditClick = () => {
        navigate(`/decks/edit?deckId=${encodeURIComponent(deck._id)}`);
    };
    const handleDuplicateClick = async () => {
        onDuplicate && onDuplicate();
        await dispatch(duplicateDeck(deck));
        dispatch(loadDeckTags());
    };

    const apiState = useSelector((state) => {
        const retState = state.api[Decks.ResyncDeck];

        if (retState && retState.success) {
            retState.message = 'Deck updated successfully';

            setTimeout(() => {
                dispatch(clearApiStatus(Decks.ResyncDeck));
            }, 1000);
        }

        return retState;
    });

    return (
        <>
            <ApiStatus
                state={apiState}
                onClose={() => dispatch(clearApiStatus(Decks.ResyncDeck))}
            />

            <div className='lobby-card'>
                <DeckHeader
                    deck={deck}
                    allowEdit={allowEdit}
                    allowFave={!editMode}
                    allowTags={allowEdit && !editMode && !!deck.username && deck.mode !== 'chimera'}
                    editMode={editMode}
                    onEdit={handleEditClick}
                    onCopy={handleDuplicateClick}
                    onDelete={handleDeleteClick}
                    onDieHover={onDieHover}
                />

                <DeckSummary
                    deck={deck}
                    magicHover={magicHover}
                    allowEdit={allowEdit}
                    editMode={editMode}
                    onEdit={handleEditClick}
                    onCopy={handleDuplicateClick}
                    onDelete={handleDeleteClick}
                />
            </div>
        </>
    );
};

export default ViewDeck;
