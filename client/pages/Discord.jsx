import React, { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';

import AlertPanel from '../Components/Site/AlertPanel';
import { finishDiscordLink } from '../redux/actions';

// Where Discord's page sends a user back to (/discord?code=...&state=...), to finish linking their
// account. Without a code, they didn't approve it.
const Discord = ({ code, state }) => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    // on a page load, Application restores the login after this page's effects have run
    const hasToken = useSelector((store) => !!store.auth.token);
    const message = useSelector((store) => store.api.CHANGE_DISCORD?.message);
    const loggedOut = !hasToken && !localStorage.getItem('refreshToken');
    const [failed, setFailed] = useState(false);
    // a code works only once
    const sent = useRef(false);

    useEffect(() => {
        if (!code || !hasToken || sent.current) {
            return;
        }

        sent.current = true;
        dispatch(finishDiscordLink(code, state)).then((response) => {
            if (response) {
                toast.success(`Linked your Discord account, ${response.name}`);
                if (response.register) {
                    // the event page goes on with registering
                    navigate(`/events/${encodeURIComponent(response.register)}`, {
                        replace: true,
                        state: { register: true }
                    });
                } else if (response.join) {
                    // so does the league's page with joining
                    navigate(`/leagues/${encodeURIComponent(response.join)}`, {
                        replace: true,
                        state: { join: true }
                    });
                } else if (response.match) {
                    // and the home screen with playing the match
                    navigate('/', { replace: true, state: { playMatch: response.match } });
                } else {
                    navigate('/profile', { replace: true });
                }
            } else {
                setFailed(true);
            }
        });
    }, [code, state, hasToken, dispatch, navigate]);

    let problem;
    if (!code) {
        problem = 'Your Discord account was not linked.';
    } else if (loggedOut) {
        problem = 'Please log in, then link your Discord account from your profile.';
    } else if (failed) {
        problem = message || 'Your Discord account could not be linked.';
    }

    if (!problem) {
        return <div>Linking your Discord account...</div>;
    }

    return (
        <AlertPanel type='danger'>
            {problem} <Link to='/profile'>Back to your profile</Link>
        </AlertPanel>
    );
};

Discord.displayName = 'Discord';

export default Discord;
