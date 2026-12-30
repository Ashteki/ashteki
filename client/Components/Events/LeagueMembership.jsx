import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from 'react-bootstrap';
import { useSelector, useStore } from 'react-redux';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import dayjs from 'dayjs';

import { discordInviteUrl } from '../../constants';
import { joinLeague, leaveLeague, loadLeagueMembership } from '../../redux/actions';
import DiscordNeeded from './DiscordNeeded';
import { useEventChange } from './useEventChange';

const matchText = ({ opponent, pairedAt }) =>
    `${opponent} (paired ${dayjs(pairedAt).format('D MMM')})`;

// Whether the viewer is in a league, and joining or leaving it. Rendered with the tag as its key.
const LeagueMembership = ({ tag, name }) => {
    const store = useStore();
    const navigate = useNavigate();
    const hasToken = useSelector((state) => !!state.auth.token);
    const isBack = !!useLocation().state?.join;
    const [me, setMe] = useState();
    const [failed, setFailed] = useState(false);
    const [needed, setNeeded] = useState();
    const [leaving, setLeaving] = useState(false);
    const [busy, change] = useEventChange();

    const load = useCallback(async () => {
        const response = await store.dispatch(loadLeagueMembership(tag));
        setMe(response);
        setFailed(!response);
    }, [store, tag]);

    useEffect(() => {
        if (hasToken) {
            load();
        }
    }, [hasToken, load]);

    const handleJoin = async () => {
        const response = await change(joinLeague(tag));
        if (response?.discordUrl) {
            // they come back to this page (Discord.jsx), to go on with it
            window.location.assign(response.discordUrl);
            return;
        }

        setNeeded(response?.discord);
        if (response && !response.discord) {
            toast.success(`You are in the ${name}. You will be paired in the next round.`);
        }
        await load();
    };

    const handleLeave = async (giveUp) => {
        if (await change(leaveLeague(tag, giveUp))) {
            toast.success(`You have left the ${name}`);
            setLeaving(false);
        }
        await load();
    };

    // back from linking their Discord account, which they did to join
    const wentOn = useRef(false);
    useEffect(() => {
        if (isBack && hasToken && !wentOn.current) {
            wentOn.current = true;
            navigate('.', { replace: true, state: null });
            handleJoin();
        }
    });

    if (!hasToken) {
        return (
            <p>
                <Link to='/login'>Log in</Link> to join the league.
            </p>
        );
    }

    if (failed || me?.membership === 'unknown') {
        return <p>Could not check whether you are in the league. Please try again shortly.</p>;
    }

    if (!me) {
        return null;
    }

    if (!me.available) {
        return (
            <p>
                Sign up in the{' '}
                <a href={discordInviteUrl} target='_blank' rel='noopener noreferrer'>
                    Ashes Discord
                </a>
                .
            </p>
        );
    }

    const { isIn, matches } = me;
    // The league's role is on their Discord account, so without a link they may be in it already.
    // Joining links the account first, and changes nothing for someone who has the role.
    if (me.membership === 'unlinked') {
        return (
            <div className='league-membership'>
                {matches.length > 0 && (
                    <p>You have a match to play against {matches.map(matchText).join(', ')}.</p>
                )}
                <p>
                    Your Discord account isn&apos;t linked to Ashteki, so we can&apos;t tell whether
                    you are in the league. Link it to join, or to carry on if you are in it already.
                </p>
                <Button variant='success' disabled={busy} onClick={handleJoin}>
                    Link Discord and join
                </Button>
            </div>
        );
    }

    if (!isIn) {
        return (
            <div className='league-membership'>
                {needed && <DiscordNeeded membership={needed} />}
                {matches.length > 0 && (
                    <p>
                        You can still play your match against {matches.map(matchText).join(', ')}.
                    </p>
                )}
                <Button variant='success' disabled={busy} onClick={handleJoin}>
                    Join
                </Button>
                <span>You will be paired in the next round.</span>
            </div>
        );
    }

    return (
        <div className='league-membership'>
            <span className='league-in'>You are in this league.</span>
            {!leaving && (
                <Button variant='secondary' size='sm' onClick={() => setLeaving(true)}>
                    Leave
                </Button>
            )}
            {leaving && (
                <>
                    <p>
                        {matches.length > 0
                            ? `You still have to play ${matches.map(matchText).join(', ')}. ` +
                              'If you leave now you give that up, and your opponent is told.'
                            : `Leave the ${name}? You won't be paired again unless you rejoin.`}
                    </p>
                    {matches.length > 0 && (
                        <Button
                            variant='primary'
                            disabled={busy}
                            onClick={() => handleLeave(false)}
                        >
                            Leave after this match
                        </Button>
                    )}
                    <Button
                        variant='danger'
                        disabled={busy}
                        onClick={() => handleLeave(matches.length > 0)}
                    >
                        {matches.length > 0 ? 'Leave now' : 'Leave'}
                    </Button>
                    <Button variant='secondary' disabled={busy} onClick={() => setLeaving(false)}>
                        Cancel
                    </Button>
                </>
            )}
        </div>
    );
};

export default LeagueMembership;
