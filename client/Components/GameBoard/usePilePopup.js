import { useEffect, useState } from 'react';

/**
 * Whether a card pile's popup is open. Clicking the pile opens or closes it. Until the player has
 * opened it themselves, it opens by itself while any of the pile's cards can be selected (and then
 * is placed over the board, see MovablePanel), and closes again when none can.
 * @param {object[]} cards
 */
const usePilePopup = (cards) => {
    const [showPopup, setShowPopup] = useState(false);
    const [manualPopup, setManualPopup] = useState(false);

    useEffect(() => {
        if (!manualPopup) {
            setShowPopup(!!cards?.some((card) => card.selectable));
        }
    }, [cards, manualPopup]);

    return {
        showPopup,
        placeOverBoard: !manualPopup,
        togglePopup: () => {
            setShowPopup(!showPopup);
            setManualPopup(!showPopup);
        },
        closePopup: () => {
            setShowPopup(false);
            setManualPopup(false);
        }
    };
};

export default usePilePopup;
