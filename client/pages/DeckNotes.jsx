import React from 'react';

// A deck's description, which is stored as its notes
const DeckNotes = ({ notes }) => {
    return (
        <div className='deck-notes'>
            <h3 id='commands'>Deck Description</h3>
            <p style={{ whiteSpace: 'pre-line' }}>{notes}</p>
        </div>
    );
};

DeckNotes.displayName = 'DeckNotes';

export default DeckNotes;
