import React, { useEffect, useMemo, useState } from 'react';
import { Button, Form } from 'react-bootstrap';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Tab, TabList, TabPanel, Tabs } from 'react-tabs';
import { toast } from 'react-toastify';
import dayjs from 'dayjs';

import AlertPanel from '../Components/Site/AlertPanel';
import DecksModal from '../Components/Events/DecksModal';
import EventSettings from '../Components/Events/EventSettings';
import { EventStandings } from '../Components/Events/EventRounds';
import ManageRounds from '../Components/Events/ManageRounds';
import { useEvent } from '../Components/Events/useEvent';
import { useEventChange } from '../Components/Events/useEventChange';
import { playerStatusText, statusText, usernamesIn } from '../eventText.mjs';
import {
    addEventPlayers,
    addOrganiser,
    changeEventPlayer,
    createEvent,
    loadLeaguePage,
    removeOrganiser,
    saveEvent,
    setEventStatus
} from '../redux/actions';
import './Events.scss';

// the buttons for each status: what they do, and what they ask first
const statusButtons = {
    draft: [
        ['open', 'Open registration', 'Everyone will see the tournament. Open it?'],
        ['cancel', 'Cancel tournament', 'Cancel the tournament? This cannot be undone.']
    ],
    registration: [
        ['start', 'Start', 'Start the tournament? Registration and submitting decks end now.'],
        ['cancel', 'Cancel tournament', 'Cancel the tournament? This cannot be undone.']
    ],
    running: [
        ['finish', 'Finish', 'Finish the tournament?'],
        ['cancel', 'Cancel tournament', 'Cancel the tournament? This cannot be undone.']
    ]
};

const playerButtons = {
    invited: ['remove'],
    registered: ['drop', 'remove'],
    dropped: ['restore'],
    declined: ['restore', 'remove'],
    removed: ['restore']
};

const buttonText = { drop: 'Drop', remove: 'Remove', restore: 'Put in' };

const logText = {
    create: 'created it',
    open: 'opened registration',
    start: 'started it',
    finish: 'finished it',
    cancel: 'cancelled it',
    settings: 'changed the settings:',
    'add organiser': 'added the organiser',
    'remove organiser': 'removed the organiser',
    invite: 'invited',
    'add players': 'added',
    drop: 'dropped',
    'drop out': 'dropped out',
    remove: 'removed',
    restore: 'put back in',
    reopenDeck: 'let another deck be submitted by',
    'publish round': 'published round',
    'close round': 'closed round',
    deadline: 'changed the deadline of round',
    result: 'changed a result:',
    'not in discord': 'took out, as not in the Ashes Discord:'
};

// A league's players, to tick those to invite, the best first
const LeaguePlayers = ({ league, chosen, onChange }) => {
    const dispatch = useDispatch();
    const [standings, setStandings] = useState();
    const [tag, year] = league.split('-');

    useEffect(() => {
        let current = true;
        const load = async () => {
            const response = await dispatch(loadLeaguePage(tag, { year }));
            if (current) {
                // the year asked for may have no rounds, and then the page has another one
                setStandings(response?.event.year === Number(year) ? response.standings : []);
            }
        };
        load();

        return () => {
            current = false;
        };
    }, [dispatch, tag, year]);

    if (!standings) {
        return <div>Loading standings...</div>;
    }

    if (!standings.length) {
        return <div>The Phoenix League of {year} has no games.</div>;
    }

    return (
        <div className='event-standings'>
            {standings.map(({ name, wins, played }, i) => (
                <label key={name}>
                    <input
                        type='checkbox'
                        checked={chosen.includes(name)}
                        onChange={(e) =>
                            onChange(
                                e.target.checked
                                    ? [...chosen, name]
                                    : chosen.filter((other) => other !== name)
                            )
                        }
                    />{' '}
                    {i + 1}. {name}{' '}
                    <span className='event-note'>
                        {wins} of {played}
                    </span>
                </label>
            ))}
        </div>
    );
};

const AddPlayers = ({ event, busy, run }) => {
    const [names, setNames] = useState('');
    const canInvite = ['draft', 'registration'].includes(event.status);
    if (!canInvite && event.status !== 'running') {
        return null;
    }

    const add = async (invite) => {
        const response = await run(addEventPlayers(event.slug, usernamesIn(names), invite));
        if (response) {
            const { added, unknown, notMembers } = response;
            toast.success(
                added.length
                    ? `${invite ? 'Invited' : 'Added'} ${added.join(', ')}`
                    : 'No one added'
            );
            if (unknown.length) {
                toast.error(`No such user: ${unknown.join(', ')}`);
            }
            if (notMembers.length) {
                toast.error(
                    `Not in the Ashes Discord, or not linked to it: ${notMembers.join(', ')}. ` +
                        'You can invite them instead.'
                );
            }
            setNames([...unknown, ...notMembers].join('\n'));
        }
    };

    return (
        <>
            <h2>Add players</h2>
            {event.league && canInvite && (
                <LeaguePlayers
                    league={event.league}
                    chosen={usernamesIn(names)}
                    onChange={(chosen) => setNames(chosen.join('\n'))}
                />
            )}
            <Form.Group controlId='event-add'>
                <Form.Label>Ashteki usernames, one on each line</Form.Label>
                <Form.Control
                    as='textarea'
                    rows={3}
                    value={names}
                    onChange={(e) => setNames(e.target.value)}
                />
            </Form.Group>
            <div className='event-actions'>
                {canInvite && (
                    <Button disabled={busy || !names.trim()} onClick={() => add(true)}>
                        Invite
                    </Button>
                )}
                <Button disabled={busy || !names.trim()} onClick={() => add(false)}>
                    Register them now
                </Button>
            </div>
        </>
    );
};

const Players = ({ event, players, busy, run }) => {
    const [shown, setShown] = useState();
    const cards = useSelector((state) => state.cards.cards);
    const isOver = ['finished', 'cancelled'].includes(event.status);
    // before the deadline they can submit another anyway
    const deadline = event.deckDeadline || event.startsAt;
    const isDeckTime =
        event.status === 'draft' ||
        (event.status === 'registration' && !(deadline && new Date(deadline) <= new Date()));
    const hasChainedStart = ({ deck }) =>
        deck?.cards.some(({ id, ff }) => ff && cards?.[id]?.isChained);
    const handleChange = ({ username }, action) => {
        if (action !== 'remove' || confirm(`Remove ${username}? They can't register again.`)) {
            run(changeEventPlayer(event.slug, username, action));
        }
    };

    return (
        <>
            {!players.length && <div>No players yet.</div>}
            {players.length > 0 && (
                <table className='table table-striped table-dark'>
                    <thead>
                        <tr>
                            <th>Player</th>
                            <th>Status</th>
                            {event.decks !== 'none' && <th>Deck</th>}
                            {!isOver && <th>Change</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {players.map((player) => (
                            <tr key={player.username}>
                                <td>
                                    {player.username}
                                    {player.discordName && (
                                        <div className='event-note'>
                                            Discord: {player.discordName}
                                        </div>
                                    )}
                                </td>
                                <td>
                                    {playerStatusText[player.status]}
                                    {player.leftDiscord && (
                                        <div className='event-warning'>
                                            Not in the Ashes Discord
                                        </div>
                                    )}
                                </td>
                                {event.decks !== 'none' && (
                                    <td>
                                        {player.deck ? (
                                            <Button size='sm' onClick={() => setShown(player)}>
                                                {cards?.[player.deck.phoenixborn[0]?.id]?.name ||
                                                    'Deck'}
                                            </Button>
                                        ) : (
                                            player.status === 'registered' && 'None yet'
                                        )}
                                        {hasChainedStart(player) && (
                                            <div className='event-note'>
                                                Chained card in the first five
                                            </div>
                                        )}
                                        {player.deckReopened && (
                                            <div className='event-note'>Can submit another</div>
                                        )}
                                    </td>
                                )}
                                {!isOver && (
                                    <td>
                                        <div className='d-flex flex-wrap gap-1'>
                                            {playerButtons[player.status].map((action) => (
                                                <Button
                                                    key={action}
                                                    size='sm'
                                                    variant={
                                                        action === 'restore' ? 'primary' : 'danger'
                                                    }
                                                    disabled={busy}
                                                    onClick={() => handleChange(player, action)}
                                                >
                                                    {buttonText[action]}
                                                </Button>
                                            ))}
                                            {event.decks !== 'none' &&
                                                !isDeckTime &&
                                                player.status === 'registered' &&
                                                !player.deckReopened && (
                                                    <Button
                                                        size='sm'
                                                        title='Lets them submit one more deck, even after the deadline'
                                                        disabled={busy}
                                                        onClick={() =>
                                                            handleChange(player, 'reopenDeck')
                                                        }
                                                    >
                                                        Reopen deck
                                                    </Button>
                                                )}
                                        </div>
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            <AddPlayers event={event} busy={busy} run={run} />
            {shown && (
                <DecksModal
                    title={`${shown.username}'s deck`}
                    decks={[{ player: shown.username, ...shown.deck }]}
                    onClose={() => setShown(undefined)}
                />
            )}
        </>
    );
};

const Organisers = ({ event, busy, run }) => {
    const [name, setName] = useState('');
    const handleAdd = async (e) => {
        e.preventDefault();
        if (await run(addOrganiser(event.slug, name))) {
            setName('');
        }
    };

    return (
        <>
            <p>
                Organisers can change everything on this page, and see every deck. They don&apos;t
                need to be able to create tournaments.
            </p>
            {event.organisers.map((username) => (
                <div key={username} className='event-actions'>
                    {username}
                    {event.organisers.length > 1 && (
                        <Button
                            size='sm'
                            variant='danger'
                            disabled={busy}
                            onClick={() =>
                                confirm(`Remove ${username} as an organiser?`) &&
                                run(removeOrganiser(event.slug, username))
                            }
                        >
                            Remove
                        </Button>
                    )}
                </div>
            ))}
            <Form className='event-actions' onSubmit={handleAdd}>
                <Form.Control
                    className='w-auto'
                    aria-label='Username of a new organiser'
                    placeholder='Username'
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                />
                <Button type='submit' disabled={busy || !name.trim()}>
                    Add organiser
                </Button>
            </Form>
        </>
    );
};

const Log = ({ log }) => (
    <table className='table table-striped table-dark'>
        <tbody>
            {[...log].reverse().map(({ at, by, action, detail }, i) => (
                <tr key={i}>
                    <td>{dayjs(at).format('D MMM YYYY, HH:mm')}</td>
                    <td>
                        {by} {logText[action] || action} {detail}
                    </td>
                </tr>
            ))}
        </tbody>
    </table>
);

// A new tournament (/events/new)
export const NewEvent = () => {
    const navigate = useNavigate();
    const [busy, change] = useEventChange();
    const handleSave = async (settings) => {
        const response = await change(createEvent(settings));
        if (response) {
            navigate(`/events/${response.slug}/manage`);
        }
    };

    return (
        <div className='full-height'>
            <div className='lobby-card events-page'>
                <h1 className='lobby-header'>New tournament</h1>
                <p>It starts as a draft, which only its organisers can see.</p>
                <EventSettings busy={busy} onSave={handleSave} />
            </div>
        </div>
    );
};

// A tournament's page for its organisers (/events/<slug>/manage)
const ManageEvent = () => {
    const { slug } = useParams();
    const { loaded, failed, reload } = useEvent(slug);
    const [busy, change] = useEventChange();

    // makes a change and shows the tournament as it then is
    const run = useMemo(
        () => async (action) => {
            const response = await change(action);
            await reload();
            return response;
        },
        [change, reload]
    );

    if (failed || (loaded && !loaded.event.isOrganiser)) {
        return (
            <AlertPanel
                type='danger'
                message='This tournament was not found, or you are not one of its organisers.'
            />
        );
    }

    if (!loaded) {
        return <div>Loading tournament...</div>;
    }

    const { event, players, rounds, standings, cutSize } = loaded;
    const isOver = ['finished', 'cancelled'].includes(event.status);
    // starting or finishing it can show everyone the decks
    const showsDecks = { start: 'open', finish: 'closed' };
    const handleStatus = (action, question) => {
        const isShown = event.decks !== 'none' && showsDecks[action] === event.reveal;
        if (confirm(question + (isShown ? ' Everyone will then see the deck lists.' : ''))) {
            run(setEventStatus(slug, action));
        }
    };
    const handleSave = async (settings) => {
        if (await run(saveEvent(slug, settings))) {
            toast.success('Saved the settings');
        }
    };

    return (
        <div className='full-height'>
            <div className='lobby-card events-page'>
                <h1 className='lobby-header'>{event.name}</h1>
                <div className='event-actions'>
                    <Link className='btn btn-primary' to={`/events/${slug}`}>
                        View its page
                    </Link>
                    <span>{statusText[event.status]}</span>
                    {(statusButtons[event.status] || []).map(([action, text, question]) => (
                        <Button
                            key={action}
                            variant={action === 'cancel' ? 'danger' : 'success'}
                            disabled={busy}
                            onClick={() => handleStatus(action, question)}
                        >
                            {text}
                        </Button>
                    ))}
                </div>
                {/* the rounds are what there is to do once it runs */}
                <Tabs key={event.status} defaultIndex={event.status === 'running' ? 1 : 0}>
                    <TabList>
                        <Tab>Players</Tab>
                        <Tab>Rounds</Tab>
                        <Tab>Standings</Tab>
                        <Tab>Settings</Tab>
                        <Tab>Organisers</Tab>
                        <Tab>Log</Tab>
                    </TabList>
                    <TabPanel>
                        <Players event={event} players={players} busy={busy} run={run} />
                    </TabPanel>
                    <TabPanel>
                        <ManageRounds
                            event={event}
                            players={players}
                            rounds={rounds}
                            busy={busy}
                            run={run}
                        />
                    </TabPanel>
                    <TabPanel>
                        {standings.length > 0 ? (
                            <EventStandings standings={standings} cutSize={cutSize} />
                        ) : (
                            <div>There are standings once the first round is published.</div>
                        )}
                    </TabPanel>
                    <TabPanel>
                        {isOver ? (
                            <div>This tournament is over, so its settings can&apos;t change.</div>
                        ) : (
                            <EventSettings
                                key={event.status}
                                event={event}
                                busy={busy}
                                onSave={handleSave}
                            />
                        )}
                    </TabPanel>
                    <TabPanel>
                        <Organisers event={event} busy={busy} run={run} />
                    </TabPanel>
                    <TabPanel>
                        <Log log={event.log} />
                    </TabPanel>
                </Tabs>
            </div>
        </div>
    );
};

ManageEvent.displayName = 'ManageEvent';

export default ManageEvent;
