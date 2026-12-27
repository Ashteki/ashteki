import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';

import AlertPanel from '../Components/Site/AlertPanel';
import EventSections from '../Components/Events/EventSections';
import { eventStatusText, gameText, playerStatusText } from '../eventText.mjs';
import { loadEvents } from '../redux/actions';
import './Events.scss';

const groups = [
    { title: 'Coming up', statuses: ['draft', 'registration'] },
    { title: 'Running', statuses: ['running'] },
    { title: 'Past', statuses: ['finished', 'cancelled'] }
];

// The tournaments (/events)
const Events = () => {
    const dispatch = useDispatch();
    const hasToken = useSelector((state) => !!state.auth.token);
    const [loaded, setLoaded] = useState();
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let current = true;
        const load = async () => {
            const response = await dispatch(loadEvents(hasToken));
            if (current) {
                setLoaded(response);
                setFailed(!response);
            }
        };
        load();

        return () => {
            current = false;
        };
    }, [dispatch, hasToken]);

    return (
        <div className='full-height'>
            <div className='lobby-card events-page'>
                <EventSections />
                {failed && (
                    <AlertPanel type='danger' message='The tournaments could not be loaded.' />
                )}
                {!failed && !loaded && <div>Loading tournaments...</div>}
                {loaded?.canCreate && (
                    <div className='event-actions'>
                        <Link className='btn btn-primary' to='/events/new'>
                            New tournament
                        </Link>
                    </div>
                )}
                {loaded && !loaded.events.length && <div>There are no tournaments yet.</div>}
                {loaded &&
                    groups.map(({ title, statuses }) => {
                        const events = loaded.events.filter(({ status }) =>
                            statuses.includes(status)
                        );
                        return (
                            events.length > 0 && (
                                <section key={title}>
                                    <h2>{title}</h2>
                                    <EventTable events={events} />
                                </section>
                            )
                        );
                    })}
            </div>
        </div>
    );
};

const EventTable = ({ events }) => (
    <table className='table table-striped table-dark'>
        <thead>
            <tr>
                <th>Tournament</th>
                <th>Starts</th>
                <th>Players</th>
                <th>Status</th>
            </tr>
        </thead>
        <tbody>
            {events.map((event) => (
                <tr key={event.slug}>
                    <td>
                        <Link to={`/events/${event.slug}`}>{event.name}</Link>
                        <div className='event-note'>{gameText(event.game)}</div>
                    </td>
                    <td>
                        {event.startsAt ? dayjs(event.startsAt).format('D MMM YYYY') : 'Not set'}
                    </td>
                    <td>
                        {event.players}
                        {event.maxPlayers && ` of ${event.maxPlayers}`}
                    </td>
                    <td>
                        {eventStatusText(event)}
                        {event.myStatus && (
                            <div className='event-note'>
                                You: {playerStatusText[event.myStatus].toLowerCase()}
                            </div>
                        )}
                    </td>
                </tr>
            ))}
        </tbody>
    </table>
);

Events.displayName = 'Events';

export default Events;
