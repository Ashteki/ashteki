import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTimes, faCheck } from '@fortawesome/free-solid-svg-icons';

import './DeckStatusSummary.scss';

const DeckStatusSummary = ({ status, showBloodCount }) => {
    let { basicRules, maxThree, hasConjurations, tenDice, uniques } = status;
    // say what is wrong, when the status says (statuses from older servers don't have the counts)
    let problems = [];
    if (!basicRules && status.cardCount !== undefined) {
        if (status.cardCount !== status.legalCardCount) {
            problems.push(`${status.cardCount} cards, needs ${status.legalCardCount}`);
        }
        if (status.phoenixbornCount !== 1) {
            problems.push(`${status.phoenixbornCount} Phoenixborn, needs 1`);
        }
    }
    const basicRulesTitle = problems.length
        ? `Basic rules (${problems.join('; ')})`
        : 'Basic rules (deck size)';
    let items = [
        { title: basicRulesTitle, value: basicRules },
        { title: 'Max 3x each card', value: maxThree },
        { title: 'Conjurations included', value: hasConjurations },
        { title: 'Dice count', value: tenDice },
        { title: 'Phoenixborn unique cards', value: uniques }
    ];
    if (status.playerCards === false) {
        items.push({ title: 'No Chimera or Dragonborn cards', value: false });
    }
    if (showBloodCount) {
        items.push({ title: 'Aspect card blood count', value: status.aspectCheck });
    }

    return (
        <ul className='deck-status-summary'>
            {items.map((item, index) => (
                <li className={item.value ? 'valid' : 'invalid'} key={index}>
                    <FontAwesomeIcon icon={item.value ? faCheck : faTimes} />
                    &nbsp;{item.title}
                </li>
            ))}
        </ul>
    );
};

export default DeckStatusSummary;
