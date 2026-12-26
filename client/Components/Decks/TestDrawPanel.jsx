import React from 'react';
import { Button } from 'react-bootstrap';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faShuffle } from '@fortawesome/free-solid-svg-icons';
import ZoomableCard from './ZoomableCard';
import { firstFiveSize, playerDiceCount } from './deckBuilder.mjs';
import { testDraw } from './deckDraw.mjs';
import './TestDrawPanel.scss';

/**
 * A test draw of a player's deck: the first five, then a random hand for each later round.
 * @param {object} props
 * @param {object} props.deck a hydrated deck
 * @param {number} props.seed which draw to show
 * @param {function(): void} props.onShuffle called to ask for another draw
 */
const TestDrawPanel = ({ deck, seed, onShuffle }) => {
    const draw = testDraw(deck, seed);
    if (!draw) {
        return <div className='test-draw'>This deck has no cards yet.</div>;
    }

    const { firstFiveCount, hands, use, hasXCost } = draw;

    return (
        <div className='test-draw'>
            <div className='test-draw-header'>
                <div className='test-draw-note'>
                    {firstFiveCount < firstFiveSize &&
                        `Only ${firstFiveCount} of the first five are set, so the rest are drawn at random. `}
                    Each later round draws five new cards, as if you played or discarded the whole
                    hand.
                </div>
                <Button variant='primary' onClick={onShuffle}>
                    <FontAwesomeIcon icon={faShuffle} /> Shuffle again
                </Button>
            </div>
            {hands.map(({ cards, play }, index) => (
                <section key={index} aria-label={`Round ${index + 1}`}>
                    <div className='test-draw-title'>
                        <span>
                            Round {index + 1}
                            {index === 0 && firstFiveCount === firstFiveSize && ': first five'}
                        </span>
                        <span
                            className={play + use > playerDiceCount ? 'test-draw-over' : undefined}
                            title={`${play} to play the cards, ${use} for repeating abilities`}
                        >
                            {play + use} of {playerDiceCount} dice
                        </span>
                    </div>
                    <div className='test-draw-hand'>
                        {cards.map(({ key, card }) => (
                            <div key={key} className='test-draw-card'>
                                <ZoomableCard card={card} noIndex={true} />
                            </div>
                        ))}
                    </div>
                </section>
            ))}
            <div className='test-draw-note'>
                Dice are to play the whole hand
                {use > 0 &&
                    `, plus ${use} each round to use round 1's ready spells and the Phoenixborn's ability once`}
                .{hasXCost && ' Costs of X count as 0.'}
            </div>
        </div>
    );
};

TestDrawPanel.displayName = 'TestDrawPanel';

export default TestDrawPanel;
