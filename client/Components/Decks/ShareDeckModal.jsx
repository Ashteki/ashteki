import React, { useEffect, useState } from 'react';
import { Button, Modal } from 'react-bootstrap';
import { useDispatch, useSelector } from 'react-redux';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCopy, faTrashCan } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';
import dayjs from 'dayjs';

import { Decks } from '../../redux/types';
import { deleteDeckShare, loadDeckShares, shareDeck, sharedDeckUrl } from '../../redux/actions';

const copyLink = (shareId) =>
    navigator.clipboard
        .writeText(sharedDeckUrl(shareId))
        .then(() => toast.success('Copied the link to the clipboard'))
        .catch((err) => toast.error(`Could not copy the link: ${err}`));

// Shares snapshots of one of the user's decks, and lists the links already shared from it
const ShareDeckModal = ({ deck, onClose }) => {
    const dispatch = useDispatch();
    const [shares, setShares] = useState();
    const [error, setError] = useState();
    const [busy, setBusy] = useState(false);
    const shareMessage = useSelector((state) => state.api[Decks.ShareDeck]?.message);

    const deckId = deck._id;
    useEffect(() => {
        let current = true;
        dispatch(loadDeckShares({ _id: deckId })).then((response) => {
            if (current) {
                setShares(response ? response.shares : []);
                if (!response) {
                    setError('The shared links could not be loaded.');
                }
            }
        });

        return () => {
            current = false;
        };
    }, [deckId, dispatch]);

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

    const handleDelete = async (shareId) => {
        if (!confirm('Stop sharing this link? Anyone who has it will no longer see the deck.')) {
            return;
        }

        const response = await dispatch(deleteDeckShare(shareId));
        if (response) {
            setShares((list) => list.filter((s) => s.shareId !== shareId));
        } else {
            toast.error('The link could not be deleted');
        }
    };

    return (
        <Modal show={true} onHide={onClose} size='lg'>
            <Modal.Header closeButton>
                <Modal.Title>Share deck: {deck.name}</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                <p>
                    A link shows the deck as it is when you share it, to anyone you send it to:
                    changes you make to the deck afterwards don&apos;t change the link. Share again
                    after editing for a link to the new version. Your notes aren&apos;t shared.
                </p>
                <Button variant='primary' className='def' onClick={handleShare} disabled={busy}>
                    Share and copy link
                </Button>
                {error && (
                    <div className='text-danger mt-2'>
                        {error === true ? shareMessage || 'The deck could not be shared.' : error}
                    </div>
                )}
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
                                    <td className='text-end py-1'>
                                        <Button
                                            size='sm'
                                            variant='secondary'
                                            title='Copy link'
                                            onClick={() => copyLink(share.shareId)}
                                            className='def'
                                        >
                                            <FontAwesomeIcon icon={faCopy} />
                                        </Button>{' '}
                                        <Button
                                            className='def'
                                            size='sm'
                                            variant='danger'
                                            title='Stop sharing'
                                            onClick={() => handleDelete(share.shareId)}
                                        >
                                            <FontAwesomeIcon icon={faTrashCan} />
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Modal.Body>
            <Modal.Footer>
                <Button variant='secondary' onClick={onClose} className='def'>
                    Close
                </Button>
            </Modal.Footer>
        </Modal>
    );
};

export default ShareDeckModal;
