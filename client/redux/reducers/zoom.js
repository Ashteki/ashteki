// The card shown enlarged on the game board. A plain reducer, not a slice: the card comes from
// the game state, and a slice would freeze it.
export default function zoom(state = { card: undefined, sticky: false }, action) {
    switch (action.type) {
        case 'ZOOM_CARD':
            return { card: action.card, sticky: !!action.options?.sticky };
        case 'CLEAR_ZOOM':
            return { card: undefined, sticky: false };
        default:
            return state;
    }
}
