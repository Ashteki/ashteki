import React from 'react';
import { Button, Modal } from 'react-bootstrap';
import { Link } from 'react-router-dom';

// Shown to a league player who pressed Play before linking their Discord account. url is Discord's
// page to approve the link, which leads back to their match (Discord.jsx).
const LinkDiscordModal = ({ url, onClose }) => (
    <Modal show={true} onHide={onClose}>
        <Modal.Header closeButton>
            <Modal.Title>Link your Discord account</Modal.Title>
        </Modal.Header>
        <Modal.Body>
            <p>
                To play league matches, you need to link your Discord account to your Ashteki
                account. You only have to do this once.
            </p>
            <ol>
                <li>Press the button below to go to Discord&apos;s site.</li>
                <li>
                    Log in with the account you use in the Ashes Discord, if asked, and approve the
                    link.
                </li>
                <li>You&apos;ll come straight back here, and into your match.</li>
            </ol>
            <p className='mb-0'>
                Ashteki only keeps your Discord id and name. You can also link or unlink your
                account from{' '}
                <Link to='/profile' onClick={onClose}>
                    your profile
                </Link>
                .
            </p>
        </Modal.Body>
        <Modal.Footer>
            <Button variant='secondary' onClick={onClose}>
                Not now
            </Button>
            <Button variant='primary' onClick={() => window.location.assign(url)}>
                Link Discord account
            </Button>
        </Modal.Footer>
    </Modal>
);

export default LinkDiscordModal;
