import React, { useCallback, useEffect, useState } from 'react';
import { Button, Form } from 'react-bootstrap';
import { useDispatch } from 'react-redux';
import { toast } from 'react-toastify';

import { linkLeagueName, loadLeagueNames } from '../../redux/actions';
import { useEventChange } from './useEventChange';

const NameRow = ({ name, busy, onLink }) => {
    const [username, setUsername] = useState(name.username || '');
    const handleSubmit = (e) => {
        e.preventDefault();
        onLink(name.discordName, username);
    };

    return (
        <tr>
            <td>{name.discordName}</td>
            <td>
                <Form className='d-flex gap-1' onSubmit={handleSubmit}>
                    <Form.Control
                        size='sm'
                        aria-label={`Ashteki username of ${name.discordName}`}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                    />
                    <Button
                        type='submit'
                        size='sm'
                        disabled={busy || !username.trim() || username === name.username}
                    >
                        Link
                    </Button>
                </Form>
            </td>
        </tr>
    );
};

// For organisers: says which users a league's Discord names are, where the bot has no link
const LeagueNames = ({ tag }) => {
    const dispatch = useDispatch();
    const [names, setNames] = useState();
    const [busy, change] = useEventChange();

    const load = useCallback(
        async (isCurrent = () => true) => {
            const response = await dispatch(loadLeagueNames(tag));
            if (isCurrent()) {
                setNames(response?.names || []);
            }
        },
        [dispatch, tag]
    );
    useEffect(() => {
        let current = true;
        load(() => current);

        return () => {
            current = false;
        };
    }, [load]);

    const handleLink = async (discordName, username) => {
        const response = await change(linkLeagueName(tag, discordName, username));
        if (response) {
            toast.success(`${discordName} is ${response.username}`);
            await load();
        }
    };

    if (!names) {
        return <div>Loading names...</div>;
    }

    return (
        <>
            <p>
                Discord names that have no link from the Discord bot&apos;s !link. A name with a
                username already was found from its games, or linked here.
            </p>
            <table className='table table-striped table-dark'>
                <thead>
                    <tr>
                        <th>Discord name</th>
                        <th>Ashteki username</th>
                    </tr>
                </thead>
                <tbody>
                    {names.map((name) => (
                        <NameRow
                            key={`${name.discordName} ${name.username}`}
                            name={name}
                            busy={busy}
                            onLink={handleLink}
                        />
                    ))}
                </tbody>
            </table>
        </>
    );
};

export default LeagueNames;
