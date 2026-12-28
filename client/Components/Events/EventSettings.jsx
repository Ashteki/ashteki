import React, { useState } from 'react';
import { Button, Form } from 'react-bootstrap';

import {
    clockText,
    decksText,
    formatText,
    formOf,
    revealText,
    settingsOf
} from '../../eventText.mjs';

// the leagues' years that a tournament's players can come from
const firstYear = 2023;
const years = Array.from(
    { length: new Date().getFullYear() - firstYear + 1 },
    (_, i) => firstYear + i
).reverse();

/**
 * The form for a tournament's settings
 * @param {object} [event] - the tournament, or none for a new one
 * @param {(settings: object) => void} onSave
 */
const EventSettings = ({ event, busy, onSave }) => {
    const [form, setForm] = useState(() => formOf(event));
    // once it runs, the players have registered by the other settings
    const isFixed = event?.status === 'running';

    const set = (field) => (e) => {
        const { value } = e.target;
        setForm((f) => ({ ...f, [field]: value }));
    };
    const setGame = (field, value) =>
        setForm((f) => ({ ...f, game: { ...f.game, [field]: value } }));
    const handleSubmit = (e) => {
        e.preventDefault();
        onSave(settingsOf(form));
    };

    const field = (name, label, props) => (
        <Form.Group controlId={`event-${name}`}>
            <Form.Label>{label}</Form.Label>
            <Form.Control value={form[name]} onChange={set(name)} {...props} />
        </Form.Group>
    );
    const select = (name, label, choices, value = form[name], onChange = set(name)) => (
        <Form.Group controlId={`event-${name}`}>
            <Form.Label>{label}</Form.Label>
            <Form.Select value={value} onChange={onChange}>
                {Object.entries(choices).map(([choice, text]) => (
                    <option key={choice} value={choice}>
                        {text}
                    </option>
                ))}
            </Form.Select>
        </Form.Group>
    );

    return (
        <Form onSubmit={handleSubmit}>
            <div className='event-form'>
                <div className='wide'>
                    {field('name', 'Name', { required: true, minLength: 3, maxLength: 80 })}
                </div>
                <div className='wide'>
                    {field('description', 'Description', {
                        as: 'textarea',
                        rows: 5,
                        maxLength: 5000
                    })}
                </div>
                {!isFixed && (
                    <>
                        {select('entry', 'Entry', {
                            open: 'Open: players register themselves',
                            invite: 'Invite only'
                        })}
                        {field('maxPlayers', 'Player limit (empty for no limit)', {
                            type: 'number',
                            min: 2,
                            max: 256
                        })}
                        {field('startsAt', 'Starts', { type: 'datetime-local' })}
                        {form.entry === 'open' &&
                            field(
                                'registrationCloses',
                                'Registration closes (empty: at the start)',
                                {
                                    type: 'datetime-local'
                                }
                            )}
                        {select('decks', 'Decks', decksText)}
                        {form.decks !== 'none' &&
                            field('deckDeadline', 'Deck deadline (empty: at the start)', {
                                type: 'datetime-local'
                            })}
                        {form.decks !== 'none' && select('reveal', 'Deck lists', revealText)}
                        {select('gameFormat', 'Format', formatText, form.game.gameFormat, (e) =>
                            setGame('gameFormat', e.target.value)
                        )}
                        {select('clockType', 'Clock', clockText, form.game.clockType, (e) =>
                            setGame('clockType', e.target.value)
                        )}
                        {form.game.clockType !== 'none' && (
                            <Form.Group controlId='event-gameTimeLimit'>
                                <Form.Label>Minutes</Form.Label>
                                <Form.Control
                                    type='number'
                                    min={5}
                                    max={180}
                                    value={form.game.gameTimeLimit}
                                    onChange={(e) => setGame('gameTimeLimit', e.target.value)}
                                />
                            </Form.Group>
                        )}
                        {select('league', 'Players from a league', {
                            '': 'None',
                            ...Object.fromEntries(
                                years.map((year) => [`phx-${year}`, `Phoenix League ${year}`])
                            )
                        })}
                        <Form.Check
                            id='event-ranked'
                            type='switch'
                            label='Ranked games'
                            className='wide'
                            checked={form.game.ranked}
                            onChange={(e) => setGame('ranked', e.target.checked)}
                        />
                    </>
                )}
            </div>
            <p className='event-note mt-2'>Times are in your own time zone.</p>
            <Button type='submit' disabled={busy}>
                {event ? 'Save settings' : 'Create draft'}
            </Button>
        </Form>
    );
};

export default EventSettings;
