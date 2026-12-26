import React from 'react';
import classNames from 'classnames';
import { Popover, OverlayTrigger } from 'react-bootstrap';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faTimes } from '@fortawesome/free-solid-svg-icons';

import DeckStatusSummary from './DeckStatusSummary';

import './DeckStatus.scss';

const DeckStatus = ({ deck, status }) => {
    let statusName;
    let className = classNames('deck-status', {
        invalid: !status.legalToPlay,
        conjurations: !status.hasConjurations,
        valid: status.legalToPlay
    });

    if (!status.legalToPlay) {
        statusName = 'Invalid';
    } else {
        statusName = 'Valid';
    }

    const popover = (
        <Popover id='deck-status-popover'>
            <Popover.Body>
                <div>
                    <DeckStatusSummary status={status} showBloodCount={deck.mode === 'chimera'} />
                </div>
            </Popover.Body>
        </Popover>
    );

    return (
        <OverlayTrigger trigger='click' rootClose placement='auto' overlay={popover}>
            <div className={className} title={statusName}>
                <span className='deck-status-name'>{statusName}</span>
                {/* shown instead of the name in a narrow deck summary (DeckSummary.scss) */}
                <span className='deck-status-icon'>
                    <FontAwesomeIcon icon={status.legalToPlay ? faCheck : faTimes} />
                </span>
            </div>
        </OverlayTrigger>
    );
};

export default DeckStatus;
