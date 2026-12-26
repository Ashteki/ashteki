import React, { useState } from 'react';
import classNames from 'classnames';
import { Button, Col, Dropdown, Row, ToggleButton, ToggleButtonGroup } from 'react-bootstrap';
import './DeckSummary.scss';
import CardListText from './CardListText';
import CardListImg from './CardListImg';
import DeckStatsPanel from './DeckStatsPanel';
import TestDrawPanel from './TestDrawPanel';
import { newDrawSeed } from './deckDraw.mjs';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChartColumn, faImage, faList, faShuffle } from '@fortawesome/free-solid-svg-icons';
import { faCopy, faPen, faShareNodes, faTrashCan } from '@fortawesome/free-solid-svg-icons';

import DeckStatus from './DeckStatus';
import { ashesDbShareUrl, ashesLiveShareUrl } from '../../util';
import { useDispatch } from 'react-redux';
import { resyncDeck } from '../../redux/actions';
import { toast } from 'react-toastify';
import { useNavigate } from 'react-router-dom';
import ShareDeckModal from './ShareDeckModal';

const DeckSummary = ({ deck, editMode, allowEdit, onEdit, onCopy, onDelete, magicHover }) => {
    const dispatch = useDispatch();
    const navigate = useNavigate();

    const [view, setView] = useState('list');
    // kept here so the draw is the same after a look at another view
    const [drawSeed, setDrawSeed] = useState(newDrawSeed);
    const [showShare, setShowShare] = useState(false);

    if (!deck) return null;

    const handleEditClick = () => {
        if (onEdit) {
            onEdit();
        }
    };
    const handleCopyClick = () => {
        if (onCopy) {
            onCopy();
        }
    };
    const handleDeleteClick = () => {
        if (onDelete) {
            onDelete();
        }
    };
    const handleUpdateClick = () => {
        dispatch(resyncDeck(deck));
    };
    const handleLinkClick = () => {
        navigate('/decks/link');
    };

    const ashesLiveLink =
        (deck?.ashesDb ? ashesDbShareUrl : ashesLiveShareUrl) + deck?.ashesLiveUuid;
    const siteName = deck?.ashesDb ? 'ashesdb' : 'ashes.live';

    const writeLinkToClipboard = (event) => {
        event.preventDefault();
        navigator.clipboard
            .writeText(ashesLiveLink)
            .then(() => toast.success('Copied url to clipboard'))
            .catch((err) => toast.error(`Could not copy deck url: ${err}`));
    };

    const isChimera = deck.mode === 'chimera';
    // the stats and test draw are about a player's dice and hand, so a chimera deck has neither
    const shownView = isChimera && ['stats', 'draw'].includes(view) ? 'list' : view;
    const combinedCards = deck.cards.concat(deck.conjurations);
    const cardCount = deck.cards.reduce((agg, val) => (agg += val.count), 0);
    return (
        <Col className='deck-summary'>
            {showShare && <ShareDeckModal deck={deck} onClose={() => setShowShare(false)} />}
            <div className='deck-cards-header'>
                <ToggleButtonGroup name='radio' value={shownView}>
                    <ToggleButton
                        key={'rad-0'}
                        id={`radio-0`}
                        type='radio'
                        value='list'
                        onChange={() => setView('list')}
                        className='mini'
                    >
                        <FontAwesomeIcon icon={faList} title='Card list' />
                    </ToggleButton>
                    <ToggleButton
                        key={'rad-1'}
                        id={`radio-1`}
                        type='radio'
                        value='images'
                        onChange={() => setView('images')}
                        className='mini'
                    >
                        <FontAwesomeIcon icon={faImage} title='Card images' />
                    </ToggleButton>
                    {!isChimera && (
                        <ToggleButton
                            key={'rad-2'}
                            id={`radio-2`}
                            type='radio'
                            value='stats'
                            onChange={() => setView('stats')}
                            className='mini'
                        >
                            <FontAwesomeIcon icon={faChartColumn} title='Dice costs' />
                        </ToggleButton>
                    )}
                    {!isChimera && (
                        <ToggleButton
                            key={'rad-3'}
                            id={`radio-3`}
                            type='radio'
                            value='draw'
                            onChange={() => setView('draw')}
                            className='mini'
                        >
                            <FontAwesomeIcon icon={faShuffle} title='Test draw' />
                        </ToggleButton>
                    )}
                </ToggleButtonGroup>
                <div className='deck-header-buttons'>
                    <div className={classNames('total-box', { 'hide-narrow': !editMode })}>
                        {cardCount}
                    </div>
                    {deck && <DeckStatus deck={deck} status={deck.status} />}
                    {!editMode && (
                        <Dropdown title='edit' className='deck-edit-dd'>
                            <Dropdown.Toggle
                                variant='primary'
                                className='deck-edit-btn'
                                id='dropdown-basic'
                            >
                                <FontAwesomeIcon icon={faPen} />
                                &nbsp;
                            </Dropdown.Toggle>

                            <Dropdown.Menu>
                                {!deck.precon_id && (
                                    <Dropdown.Item href='#' onClick={handleEditClick}>
                                        <FontAwesomeIcon icon={faPen} /> Edit
                                    </Dropdown.Item>
                                )}
                                <Dropdown.Item href='#' onClick={handleCopyClick}>
                                    <FontAwesomeIcon icon={faCopy} /> Copy
                                </Dropdown.Item>
                                {!deck.precon_id && (
                                    <Dropdown.Item href='#' onClick={handleDeleteClick}>
                                        <FontAwesomeIcon icon={faTrashCan} /> Delete
                                    </Dropdown.Item>
                                )}
                                {!deck.ashesLiveUuid && (
                                    <Dropdown.Item href='#' onClick={handleLinkClick}>
                                        <span className='phg-basic-magic'></span>&nbsp;Link
                                    </Dropdown.Item>
                                )}
                            </Dropdown.Menu>
                        </Dropdown>
                    )}
                    {!editMode && allowEdit && !deck.precon_id && (
                        <Button
                            variant='primary'
                            className='mini'
                            title='Share'
                            onClick={() => setShowShare(true)}
                        >
                            <FontAwesomeIcon icon={faShareNodes} />
                        </Button>
                    )}
                    {!editMode && allowEdit && (
                        <div className='deck-buttons text-center'>
                            {deck.ashesLiveUuid && (
                                <Dropdown variant='warning' className='ashes-live' title={siteName}>
                                    <Dropdown.Toggle split variant='warning' id='dropdown-basic'>
                                        <span className='phg-basic-magic'></span>&nbsp;
                                    </Dropdown.Toggle>

                                    <Dropdown.Menu>
                                        <Dropdown.Item href='#' onClick={handleUpdateClick}>
                                            Update
                                        </Dropdown.Item>
                                        <Dropdown.Item href={ashesLiveLink}>
                                            Go to {siteName}
                                        </Dropdown.Item>
                                        <Dropdown.Item href='#' onClick={writeLinkToClipboard}>
                                            Copy {siteName} url
                                        </Dropdown.Item>
                                    </Dropdown.Menu>
                                </Dropdown>
                            )}
                        </div>
                    )}
                </div>
            </div>
            <div className='deck-cards'>
                {shownView === 'stats' && <DeckStatsPanel deck={deck} />}
                {shownView === 'draw' && (
                    <TestDrawPanel
                        deck={deck}
                        seed={drawSeed}
                        onShuffle={() => setDrawSeed(newDrawSeed())}
                    />
                )}
                {shownView === 'images' && (
                    <>
                        {!isChimera && (
                            <>
                                <div className='basic-title'>First Five</div>{' '}
                                <CardListImg
                                    deckCards={deck.cards.filter((c) => c.ff)}
                                    noIndex={true}
                                />
                            </>
                        )}
                        <div className='basic-title'>All Cards</div>

                        <CardListImg deckCards={deck.cards} />
                        <div className='basic-title'>Conjurations</div>
                        <CardListImg deckCards={deck.conjurations} />
                    </>
                )}
                {shownView === 'list' && (
                    <CardListText deckCards={combinedCards} highlight={magicHover} />
                )}
            </div>
            {deck.notes && (
                <>
                    <div className='basic-title'>Description</div>
                    <div className='deck-card-group deck-notes'>{deck.notes}</div>
                </>
            )}
            {deck.played > 0 && (
                <Row>
                    <Col sm='9'>
                        <table style={{ width: '100%' }}>
                            <tbody>
                                <tr>
                                    <th>Win</th>
                                    <th>Loss</th>
                                    <th>Total</th>
                                    <th>Win Rate</th>
                                </tr>
                                <tr>
                                    <td>{deck.wins}</td>
                                    <td>{deck.played - deck.wins}</td>
                                    <td>{parseInt(deck.played)}</td>
                                    <td>{deck.winRate?.toFixed(0)}%</td>
                                </tr>
                            </tbody>
                        </table>
                    </Col>
                </Row>
            )}
        </Col>
    );
};

DeckSummary.displayName = 'DeckSummary';

export default DeckSummary;
