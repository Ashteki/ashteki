import React from 'react';

const DeckNotes = ({ notes }) => {
    return (
        <div className='deck-notes'>
            <h3 id='commands'>Deck Notes</h3>
            <p style={{ whiteSpace: 'pre-line' }}>{notes}</p>
        </div>
    );
};

DeckNotes.displayName = 'DeckNotes';

export default DeckNotes;
