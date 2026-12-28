import React, { useCallback, useEffect, useState } from 'react';
import { Button, Col, Form } from 'react-bootstrap';
import { faCheck, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useSelector, useStore } from 'react-redux';
import { toast } from 'react-toastify';

import { discordInviteUrl } from '../../constants';
import { loadDiscord, startDiscordLink, unlinkDiscord } from '../../redux/actions';

const membershipText = {
    member: 'A member of the Ashes Discord',
    pending: 'You still have to accept the rules of the Ashes Discord.',
    none: 'You are not in the Ashes Discord.',
    unknown: 'Could not check whether you are in the Ashes Discord.'
};

const inviteText = {
    pending: 'Click here to open it',
    none: 'Click here to join'
};

// The user's Discord account on their profile. Not shown where accounts can't be linked.
const DiscordLink = () => {
    const store = useStore();
    const hasToken = useSelector((state) => !!state.auth.token);
    const [discord, setDiscord] = useState();
    const [busy, setBusy] = useState(false);

    const load = useCallback(
        () => store.dispatch(loadDiscord()).then((response) => setDiscord(response)),
        [store]
    );

    useEffect(() => {
        if (hasToken) {
            load();
        }
    }, [hasToken, load]);

    const change = async (action) => {
        setBusy(true);
        const response = await store.dispatch(action);
        setBusy(false);
        if (!response) {
            toast.error(
                store.getState().api.CHANGE_DISCORD?.message || 'That could not be changed.'
            );
        }

        return response;
    };

    const handleLink = async () => {
        const response = await change(startDiscordLink());
        if (response) {
            window.location.assign(response.url);
        }
    };

    const handleUnlink = async () => {
        if (confirm('Unlink your Discord account?') && (await change(unlinkDiscord()))) {
            await load();
        }
    };

    if (!discord?.available && !discord?.name) {
        return null;
    }

    const { name, membership } = discord;
    const isMember = membership === 'member';
    return (
        <Form.Group as={Col} md='6' className='mb-3'>
            <Form.Label>Discord</Form.Label>
            {name ? (
                <>
                    <div className='profile-discord'>
                        <span className='profile-discord-name'>{name}</span>
                        <Button variant='secondary' disabled={busy} onClick={handleUnlink}>
                            Unlink Account
                        </Button>
                    </div>
                    <div className='profile-discord-membership'>
                        <FontAwesomeIcon
                            className={isMember ? 'is-member' : 'not-member'}
                            icon={isMember ? faCheck : faTriangleExclamation}
                        />{' '}
                        {membershipText[membership]}{' '}
                        {inviteText[membership] && (
                            <a href={discordInviteUrl} target='_blank' rel='noopener noreferrer'>
                                {inviteText[membership]}
                            </a>
                        )}
                    </div>
                </>
            ) : (
                <div>
                    <Button variant='secondary' disabled={busy} onClick={handleLink}>
                        Link Account
                    </Button>
                </div>
            )}
        </Form.Group>
    );
};

export default DiscordLink;
