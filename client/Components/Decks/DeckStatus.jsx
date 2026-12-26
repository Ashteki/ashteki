import React from 'react';
import classNames from 'classnames';
import { Popover, OverlayTrigger } from 'react-bootstrap';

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
            <div className={className}>{statusName}</div>
        </OverlayTrigger>
    );
};

export default DeckStatus;
