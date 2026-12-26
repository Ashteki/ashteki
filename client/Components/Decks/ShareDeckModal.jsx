import React, { useCallback, useEffect, useState } from 'react';
import { Button, Modal } from 'react-bootstrap';
import { useDispatch, useSelector } from 'react-redux';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCopy, faTrashCan } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';
import dayjs from 'dayjs';

import { Decks } from '../../redux/types';
import {
    deleteDeckShare,
    hideDeckOwner,
    loadDeckShares,
    publishDeckShare,
    shareDeck,
    sharedDeckUrl
} from '../../redux/actions';
import { shareStatuses } from './shareStatus.mjs';

const copyLink = (shareId) =>
    navigator.clipboard
        .writeText(sharedDeckUrl(shareId))
        .then(() => toast.success('Copied the link to the clipboard'))
        .catch((err) => toast.error(`Could not copy the link: ${err}`));

const statusText = {
    link: 'Link only',
    listed: 'Published',
    older: 'Older published version',
    withdrawn: 'Withdrawn'
};

// Shares snapshots of one of the user's decks, and lists the links already shared from it
const ShareDeckModal = ({ deck, onClose }) => {
    const dispatch = useDispatch();
    const [shares, setShares] = useState();
    const [error, setError] = useState();
    const [busy, setBusy] = useState(false);
    const shareMessage = useSelector((state) => state.api[Decks.ShareDeck]?.message);
    const publishMessage = useSelector((state) => state.api[Decks.PublishDeck]?.message);
    const statuses = shareStatuses(shares || []);

    const deckId = deck._id;
    const loadShares = useCallback(
        async (isCurrent = () => true) => {
            const response = await dispatch(loadDeckShares({ _id: deckId }));
            if (isCurrent()) {
                setShares(response ? response.shares : []);
                if (!response) {
                    setError('The shared links could not be loaded.');
                }
            }
        },
        [deckId, dispatch]
    );
    useEffect(() => {
        let current = true;
        loadShares(() => current);

        return () => {
            current = false;
        };
    }, [loadShares]);

    const handleShare = async () => {
        setBusy(true);
        setError(undefined);
        const response = await dispatch(shareDeck(deck));
        setBusy(false);
        if (!response) {
            setError(true);
            return;
        }

        const share = response.share;
        setShares((list) => [share, ...(list || []).filter((s) => s.shareId !== share.shareId)]);
        copyLink(share.shareId);
    };

    // Shares the deck as it is now and publishes that snapshot. No question first: the text above
    // the button says what publishing does.
    const handleShareAndPublish = async () => {
        setBusy(true);
        setError(undefined);
        const response = await dispatch(shareDeck(deck));
        if (!response) {
            setError(true);
        } else if (statuses[response.share.shareId] === 'listed') {
            // an unchanged deck gives the same snapshot again
            toast.info('This version of the deck is already published');
        } else {
            if (await dispatch(publishDeckShare(response.share.shareId))) {
                toast.success('Published the deck');
            } else {
                setError('publish');
            }

            await loadShares();
        }

        setBusy(false);
    };

    const handleDelete = async (shareId, published) => {
        const question = published
            ? 'Withdraw this deck from the published decks? Players who have copied, played or liked it keep it; for everyone else its link stops working.'
            : 'Stop sharing this link? Anyone who has it will no longer see the deck.';
        if (!confirm(question)) {
            return;
        }

        if (await dispatch(deleteDeckShare(shareId))) {
            await loadShares();
        } else {
            toast.error('The link could not be deleted');
        }
    };

    const handlePublish = async (shareId) => {
        if (
            !confirm(
                'List this deck in the published decks, with your name, for everyone to see, play and copy? You can withdraw it later, but players who have copied, played or liked it by then keep it.'
            )
        ) {
            return;
        }

        setError(undefined);
        if (await dispatch(publishDeckShare(shareId))) {
            await loadShares();
        } else {
            setError('publish');
        }
    };

    const handleHideOwner = async (shareId) => {
        if (!confirm('Take your name off this withdrawn deck, and off the copies made of it?')) {
            return;
        }

        if (await dispatch(hideDeckOwner(shareId))) {
            await loadShares();
        } else {
            toast.error('Your name could not be removed');
        }
    };

    let errorText = error;
    if (error === true) {
        errorText = shareMessage || 'The deck could not be shared.';
    } else if (error === 'publish') {
        errorText = publishMessage || 'The deck could not be published.';
    }

    return (
        <Modal show={true} onHide={onClose} size='lg'>
            <Modal.Header closeButton>
                <Modal.Title>Share deck: {deck.name}</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                <p>
                    A link shows the deck as it is when you share it, to anyone you send it to:
                    changes you make to the deck afterwards don&apos;t change the link. Share again
                    after editing for a link to the new version. The deck&apos;s description is
                    shared with it.
                </p>
                {deck.mode !== 'chimera' && (
                    <p>
                        Only people with the link see a shared deck, unless you publish it: then it
                        is listed in the published decks, with your name, for everyone to see, play
                        and copy. You can withdraw it later, but players who have copied, played or
                        liked it by then keep it.
                    </p>
                )}
                <Button variant='primary' onClick={handleShare} disabled={busy}>
                    Share and copy link
                </Button>{' '}
                {deck.mode !== 'chimera' && (
                    <Button
                        variant='success'
                        title='Publish the deck as it is now'
                        onClick={handleShareAndPublish}
                        disabled={busy || !shares}
                    >
                        Publish
                    </Button>
                )}
                {errorText && <div className='text-danger mt-2'>{errorText}</div>}
                <h5 className='mt-3'>Shared links</h5>
                {!shares && <div>Loading...</div>}
                {shares?.length === 0 && <div>This deck hasn&apos;t been shared yet.</div>}
                {shares?.length > 0 && (
                    <table className='w-100'>
                        <tbody>
                            {shares.map((share) => (
                                <tr key={share.shareId} className='border-bottom'>
                                    <td>{dayjs(share.shared).format('D MMM YYYY HH:mm')}</td>
                                    <td>
                                        <a
                                            href={sharedDeckUrl(share.shareId)}
                                            target='_blank'
                                            rel='noopener noreferrer'
                                        >
                                            Open
                                        </a>
                                    </td>
                                    <td>{statusText[statuses[share.shareId]]}</td>
                                    <td className='text-end py-1'>
                                        {deck.mode !== 'chimera' &&
                                            statuses[share.shareId] !== 'listed' && (
                                                <Button
                                                    size='sm'
                                                    variant='primary'
                                                    onClick={() => handlePublish(share.shareId)}
                                                >
                                                    Publish
                                                </Button>
                                            )}{' '}
                                        {share.withdrawn &&
                                            !share.anonymous &&
                                            !Object.values(statuses).includes('listed') && (
                                                <Button
                                                    size='sm'
                                                    variant='secondary'
                                                    onClick={() => handleHideOwner(share.shareId)}
                                                >
                                                    Remove my name
                                                </Button>
                                            )}{' '}
                                        <Button
                                            size='sm'
                                            variant='secondary'
                                            title='Copy link'
                                            onClick={() => copyLink(share.shareId)}
                                        >
                                            <FontAwesomeIcon icon={faCopy} />
                                        </Button>{' '}
                                        {!share.withdrawn && (
                                            <Button
                                                size='sm'
                                                variant='danger'
                                                title={
                                                    share.published ? 'Withdraw' : 'Stop sharing'
                                                }
                                                onClick={() =>
                                                    handleDelete(share.shareId, !!share.published)
                                                }
                                            >
                                                {share.published ? (
                                                    'Withdraw'
                                                ) : (
                                                    <FontAwesomeIcon icon={faTrashCan} />
                                                )}
                                            </Button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Modal.Body>
            <Modal.Footer>
                <Button variant='secondary' onClick={onClose}>
                    Close
                </Button>
            </Modal.Footer>
        </Modal>
    );
};

export default ShareDeckModal;
