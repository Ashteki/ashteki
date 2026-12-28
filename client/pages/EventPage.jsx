import React, { useEffect, useRef, useState } from 'react';
import { Button } from 'react-bootstrap';
import { faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useSelector } from 'react-redux';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Tab, TabList, TabPanel, Tabs } from 'react-tabs';
import { toast } from 'react-toastify';
import dayjs from 'dayjs';

import AlertPanel from '../Components/Site/AlertPanel';
import DecksModal from '../Components/Events/DecksModal';
import DiscordNeeded from '../Components/Events/DiscordNeeded';
import { EventRounds, EventStandings } from '../Components/Events/EventRounds';
import EventSections from '../Components/Events/EventSections';
import SelectDeckModal from '../Components/Games/SelectDeckModal';
import { useEvent } from '../Components/Events/useEvent';
import { useEventChange } from '../Components/Events/useEventChange';
import {
    decksText,
    eventStatusText,
    gameText,
    playerStatusText,
    revealText
} from '../eventText.mjs';
import { winnerOf } from '../tournamentRounds.mjs';
import { discordInviteUrl } from '../constants';
import { registerForEvent, submitEventDeck, withdrawFromEvent } from '../redux/actions';
import './Events.scss';

const formatTime = (date) => dayjs(date).format('ddd D MMM YYYY, HH:mm');

const Facts = ({ event, players, winner }) => {
    const playing = players.map(({ username }) => username);
    const alsoPlaying = event.organisers.filter((username) => playing.includes(username));
    const facts = [
        ['Status', eventStatusText(event)],
        winner && ['Winner', <strong key='winner'>{winner}</strong>],
        ['Starts', event.startsAt ? formatTime(event.startsAt) : 'Not set yet'],
        event.entry === 'open' &&
            event.registrationCloses && [
                'Registration closes',
                formatTime(event.registrationCloses)
            ],
        event.entry === 'invite' && ['Entry', 'By invitation'],
        event.needsDiscord && ['Players', 'Members of the Ashes Discord'],
        ['Games', gameText(event.game)],
        ['Decks', decksText[event.decks]],
        event.decks !== 'none' &&
            event.deckDeadline && ['Deck deadline', formatTime(event.deckDeadline)],
        event.decks !== 'none' && ['Deck lists', revealText[event.reveal]],
        event.league && [
            'Players from',
            <Link key='league' to={`/leagues/phx?year=${event.league.split('-')[1]}`}>
                Phoenix League {event.league.split('-')[1]}
            </Link>
        ],
        [
            event.organisers.length > 1 ? 'Organisers' : 'Organiser',
            event.organisers.join(', ') +
                (alsoPlaying.length ? ` (also playing: ${alsoPlaying.join(', ')})` : '')
        ]
    ].filter(Boolean);

    return (
        <dl className='event-facts'>
            {facts.map(([name, value]) => (
                <React.Fragment key={name}>
                    <dt>{name}</dt>
                    <dd>{value}</dd>
                </React.Fragment>
            ))}
        </dl>
    );
};

// What the viewer can do: register, submit a deck or leave
const MyEntry = ({ event, me, reload, onShowDeck, isBack }) => {
    const navigate = useNavigate();
    const [busy, change] = useEventChange();
    const [choosing, setChoosing] = useState(false);
    const [membership, setMembership] = useState();
    const run = async (action, message) => {
        if (await change(action)) {
            toast.success(message);
        }
        await reload();
    };

    const handleRegister = async () => {
        const response = await change(registerForEvent(event.slug));
        if (response?.discordUrl) {
            // they come back to this page (Discord.jsx), to go on with it
            window.location.assign(response.discordUrl);
            return;
        }

        setMembership(response?.discord);
        if (response && !response.discord) {
            toast.success('You are registered');
        }
        await reload();
    };

    // back from linking their Discord account, which they did to register
    const wentOn = useRef(false);
    useEffect(() => {
        if (isBack && !wentOn.current) {
            wentOn.current = true;
            navigate('.', { replace: true, state: null });
            handleRegister();
        }
    });

    const isIn = me?.status === 'registered';
    const isOn = ['registration', 'running'].includes(event.status);
    const handleWithdraw = () => {
        const question = {
            invited: 'Decline the invitation?',
            running: 'Drop out of the tournament? Only an organiser can put you back in.'
        };
        if (confirm(question[me.status] || question[event.status] || 'Leave the tournament?')) {
            run(withdrawFromEvent(event.slug), 'You are not playing in the tournament');
        }
    };
    const handleDeck = (deck) => {
        setChoosing(false);
        run(submitEventDeck(event.slug, deck), 'Submitted a copy of your deck');
    };

    return (
        <section className='event-me'>
            {me && me.status !== 'registered' && (
                <div>
                    {me.status === 'invited'
                        ? 'You are invited to this tournament.'
                        : `You: ${playerStatusText[me.status].toLowerCase()}.`}
                </div>
            )}
            {me?.leftDiscord && ['registered', 'declined'].includes(me.status) && !membership && (
                <div className='event-warning'>
                    <FontAwesomeIcon icon={faTriangleExclamation} />{' '}
                    {isIn
                        ? 'You have left the Ashes Discord, so the organisers may not be able to reach you. '
                        : 'You lost your place, as you were not in the Ashes Discord. '}
                    <a href={discordInviteUrl} target='_blank' rel='noopener noreferrer'>
                        Click here to join
                    </a>
                </div>
            )}
            {membership && <DiscordNeeded membership={membership} />}
            {isIn && event.status !== 'cancelled' && (
                <div className='event-playing'>
                    {event.status === 'finished'
                        ? 'You played in this tournament.'
                        : 'You are playing in this tournament.'}
                </div>
            )}
            {isIn && event.decks !== 'none' && (
                <div>
                    {me.deck ? (
                        <>
                            <div className='event-deck'>
                                Your deck:
                                <Button size='sm' onClick={() => onShowDeck(me)}>
                                    {me.deck.name || 'Unnamed deck'}
                                </Button>
                            </div>
                            <div>Submitted {formatTime(me.deck.submitted)}</div>
                            <div>
                                Changing the deck on your decks page doesn&apos;t change it here.
                            </div>
                            {event.canSubmitDeck && (
                                <div>To use a newer version of this deck, resubmit it here.</div>
                            )}
                        </>
                    ) : event.decks === 'required' ? (
                        'You have not submitted a deck yet.'
                    ) : (
                        'You can submit a deck if you want to.'
                    )}
                </div>
            )}
            <div className='event-actions mb-0'>
                {event.canRegister && (
                    <Button variant='success' disabled={busy} onClick={handleRegister}>
                        {me?.status === 'invited' ? 'Accept' : 'Register'}
                    </Button>
                )}
                {event.canSubmitDeck && (
                    <Button
                        variant={me.deck ? 'primary' : 'success'}
                        disabled={busy}
                        onClick={() => setChoosing(true)}
                    >
                        {me.deck ? 'Use a different deck' : 'Submit a deck'}
                    </Button>
                )}
                {isOn && ['invited', 'registered'].includes(me?.status) && (
                    <Button variant='danger' disabled={busy} onClick={handleWithdraw}>
                        {me.status === 'invited'
                            ? 'Decline'
                            : event.status === 'running'
                              ? 'Drop out'
                              : 'Leave'}
                    </Button>
                )}
            </div>
            {choosing && (
                <SelectDeckModal
                    gameFormat={event.game.gameFormat}
                    playerIsMe
                    onClose={() => setChoosing(false)}
                    onDeckSelected={handleDeck}
                />
            )}
        </section>
    );
};

// A tournament (/events/<slug>)
const EventPage = () => {
    const { slug } = useParams();
    const user = useSelector((state) => state.account.user);
    const { loaded, failed, reload } = useEvent(slug);
    const [shown, setShown] = useState();
    const isBack = !!useLocation().state?.register;

    if (failed) {
        return <AlertPanel type='danger' message='This tournament was not found.' />;
    }

    const { event, players, rounds, standings, cutSize } = loaded || {};
    const me = players?.find(({ isMe }) => isMe);
    // an organiser is sent all the players; here they are the ones others see
    const playing = players?.filter(({ status }) => ['registered', 'dropped'].includes(status));

    return (
        <div className='full-height'>
            <div className='lobby-card events-page'>
                <EventSections />
                {!loaded && <div>Loading tournament...</div>}
                {loaded && (
                    <div className='event-columns'>
                        <div className='event-details'>
                            <h1 className='lobby-header'>{event.name}</h1>
                            {event.isOrganiser && (
                                <div className='event-actions'>
                                    <Link className='btn btn-primary' to={`/events/${slug}/manage`}>
                                        Manage
                                    </Link>
                                    {event.status === 'draft' && (
                                        <span>Only its organisers can see this draft.</span>
                                    )}
                                </div>
                            )}
                            {event.description && (
                                <p className='event-description'>{event.description}</p>
                            )}
                            <Facts
                                event={event}
                                players={playing}
                                winner={winnerOf(event, standings, cutSize)}
                            />
                        </div>
                        <div>
                            {(me || event.canRegister || isBack) && (
                                <MyEntry
                                    event={event}
                                    me={me}
                                    reload={reload}
                                    onShowDeck={setShown}
                                    isBack={isBack}
                                />
                            )}
                            {!user && event.status === 'registration' && (
                                <p>
                                    <Link to='/login'>Log in</Link> to register.
                                </p>
                            )}
                            <h2>
                                Players (
                                {playing.filter(({ status }) => status === 'registered').length}
                                {event.maxPlayers && ` of ${event.maxPlayers}`})
                            </h2>
                            {playing.length > 0 && (
                                <table className='table table-striped table-dark'>
                                    <tbody>
                                        {playing.map((player) => (
                                            <tr key={player.username}>
                                                <td>{player.username}</td>
                                                <td>
                                                    {player.status === 'dropped' &&
                                                        playerStatusText.dropped}
                                                </td>
                                                <td>
                                                    {player.deck && (
                                                        <Button
                                                            variant='primary'
                                                            size='sm'
                                                            onClick={() => setShown(player)}
                                                        >
                                                            Deck
                                                        </Button>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>
                )}
                {rounds?.length > 0 && (
                    <Tabs className='event-rounds'>
                        <TabList>
                            <Tab>Rounds</Tab>
                            <Tab>Standings</Tab>
                        </TabList>
                        <TabPanel>
                            <EventRounds rounds={rounds} isRunning={event.status === 'running'} />
                        </TabPanel>
                        <TabPanel>
                            <EventStandings standings={standings} cutSize={cutSize} />
                        </TabPanel>
                    </Tabs>
                )}
                {shown && (
                    <DecksModal
                        title={`${shown.username}'s deck`}
                        decks={[{ player: shown.username, ...shown.deck }]}
                        onClose={() => setShown(undefined)}
                    />
                )}
            </div>
        </div>
    );
};

EventPage.displayName = 'EventPage';

export default EventPage;
