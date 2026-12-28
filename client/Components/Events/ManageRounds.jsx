import React, { useState } from 'react';
import { Button, Form } from 'react-bootstrap';
import classNames from 'classnames';

import { fromField, toField } from '../../eventText.mjs';
import {
    closeRound,
    draftRound,
    publishRound,
    setMatchResult,
    setRoundDeadline
} from '../../redux/actions';
import {
    cutSizes,
    haveMet,
    nextStep,
    resultText,
    roundName,
    startingPlayers,
    suggestedRounds,
    swapPlayers
} from '../../tournamentRounds.mjs';
import { PlayerCell } from './EventRounds';

const Deadline = ({ value, onChange }) => (
    <Form.Group controlId='round-deadline' className='mb-2'>
        <Form.Label>Play by (a guide: the round stays open until you close it)</Form.Label>
        <Form.Control
            className='w-auto'
            type='datetime-local'
            value={value}
            onChange={(e) => onChange(e.target.value)}
        />
    </Form.Group>
);

// A round that isn't published yet. Clicking two players swaps them.
const Draft = ({ draft, busy, onChange, onPublish, onCancel }) => {
    const [chosen, setChosen] = useState();
    const [deadline, setDeadline] = useState('');
    const { number, stage, pairs, met } = draft;
    const handleClick = (name) => {
        if (!chosen) {
            setChosen(name);
            return;
        }

        onChange({ ...draft, pairs: swapPlayers(pairs, chosen, name) });
        setChosen(undefined);
    };

    return (
        <section className='event-me'>
            <h2>{roundName({ number, stage, matches: pairs })}: not published yet</h2>
            <p>Only you can see this. To swap two players, click one and then the other.</p>
            <table className='table table-striped table-dark'>
                <tbody>
                    {pairs.map((pair, i) => (
                        <tr key={i}>
                            {[0, 1].map((j) => (
                                <td key={j}>
                                    {pair[j] ? (
                                        <Button
                                            size='sm'
                                            className={classNames({
                                                'event-chosen': chosen === pair[j]
                                            })}
                                            aria-pressed={chosen === pair[j]}
                                            onClick={() => handleClick(pair[j])}
                                        >
                                            {pair[j]}
                                        </Button>
                                    ) : (
                                        'Bye'
                                    )}
                                </td>
                            ))}
                            <td>
                                {haveMet(met, pair) && (
                                    <span className='event-warning'>Have met before</span>
                                )}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <Deadline value={deadline} onChange={setDeadline} />
            <div className='event-actions mb-0'>
                <Button
                    variant='success'
                    disabled={busy}
                    onClick={() => onPublish({ ...draft, deadline: fromField(deadline) })}
                >
                    Publish
                </Button>
                <Button variant='danger' disabled={busy} onClick={onCancel}>
                    Discard
                </Button>
            </div>
        </section>
    );
};

const ResultForm = ({ match, round, busy, onSave, onCancel }) => {
    const { players, result } = match;
    const [type, setType] = useState(result?.type || 'forfeit');
    const [winner, setWinner] = useState(result?.winner || '');
    const [points, setPoints] = useState(result?.bloodPoints?.loser ?? 0);
    const hasWinner = ['played', 'forfeit'].includes(type);
    const handleSubmit = (e) => {
        e.preventDefault();
        onSave({ type, ...(hasWinner && { winner, loserPoints: points }) });
    };

    return (
        <Form className='event-actions' onSubmit={handleSubmit}>
            <Form.Select
                className='w-auto'
                aria-label='Result'
                value={type}
                onChange={(e) => setType(e.target.value)}
            >
                <option value='played'>Played</option>
                <option value='forfeit'>Forfeit</option>
                {round.stage !== 'cut' && <option value='noresult'>No result</option>}
                {result && !round.closedAt && <option value='open'>To be played again</option>}
            </Form.Select>
            {hasWinner && (
                <Form.Select
                    className='w-auto'
                    aria-label='Winner'
                    required
                    value={winner}
                    onChange={(e) => setWinner(e.target.value)}
                >
                    <option value=''>Who won?</option>
                    {players.map((name) => (
                        <option key={name} value={name}>
                            {name} won
                        </option>
                    ))}
                </Form.Select>
            )}
            {type === 'played' && (
                <Form.Control
                    className='event-points'
                    type='number'
                    min={0}
                    max={100}
                    aria-label="The loser's blood points"
                    title="The loser's blood points: the wounds on the winner's Phoenixborn"
                    value={points}
                    onChange={(e) => setPoints(e.target.value)}
                />
            )}
            <Button type='submit' size='sm' disabled={busy}>
                Save
            </Button>
            <Button size='sm' variant='secondary' onClick={onCancel}>
                Cancel
            </Button>
        </Form>
    );
};

// The last round, with its results to enter or correct
const Round = ({ event, round, busy, run }) => {
    const [editing, setEditing] = useState();
    const [deadline, setDeadline] = useState(toField(round.deadline));
    const open = round.matches.filter(({ result }) => !result).length;
    const handleSave = async (body) => {
        if (await run(setMatchResult(event.slug, editing, body))) {
            setEditing(undefined);
        }
    };
    const handleClose = () => {
        if (confirm(`Close ${roundName(round)}? Its matches can't be played after that.`)) {
            run(closeRound(event.slug));
        }
    };

    return (
        <section>
            <h2>
                {roundName(round)}{' '}
                <span className='event-note'>{round.closedAt ? 'Closed' : `${open} to play`}</span>
            </h2>
            <table className='table table-striped table-dark'>
                <tbody>
                    {round.matches.map((match) => (
                        <tr key={match.id}>
                            <td>
                                <PlayerCell name={match.players[0]} winner={match.result?.winner} />
                            </td>
                            <td>
                                <PlayerCell name={match.players[1]} winner={match.result?.winner} />
                            </td>
                            <td>
                                {editing === match.id ? (
                                    <ResultForm
                                        match={match}
                                        round={round}
                                        busy={busy}
                                        onSave={handleSave}
                                        onCancel={() => setEditing(undefined)}
                                    />
                                ) : (
                                    <>
                                        {resultText(match, !round.closedAt)}{' '}
                                        {!match.bye && event.status === 'running' && (
                                            <Button
                                                size='sm'
                                                disabled={busy}
                                                onClick={() => setEditing(match.id)}
                                            >
                                                {match.result ? 'Correct' : 'Enter result'}
                                            </Button>
                                        )}
                                    </>
                                )}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            {!round.closedAt && event.status === 'running' && (
                <>
                    <Deadline value={deadline} onChange={setDeadline} />
                    <div className='event-actions'>
                        <Button
                            disabled={busy || deadline === toField(round.deadline)}
                            onClick={() => run(setRoundDeadline(event.slug, fromField(deadline)))}
                        >
                            Save deadline
                        </Button>
                        <Button
                            variant='success'
                            disabled={busy || open > 0}
                            title={open > 0 ? 'Every match needs a result first' : undefined}
                            onClick={handleClose}
                        >
                            Close round
                        </Button>
                    </div>
                </>
            )}
        </section>
    );
};

// An organiser's part of a tournament's rounds: pairing them, their results and closing them
const ManageRounds = ({ event, players, rounds, busy, run }) => {
    const [draft, setDraft] = useState();
    const playing = players.filter(({ status }) => status === 'registered').length;
    if (event.status !== 'running' && !rounds.length) {
        return <div>Rounds are paired once the tournament has started.</div>;
    }

    const started = startingPlayers(rounds, playing);
    const step = event.status === 'running' ? nextStep(rounds) : undefined;
    const pair = async (choice) => {
        const response = await run(draftRound(event.slug, choice));
        if (response) {
            setDraft(response);
        }
    };
    const publish = async (round) => {
        if (await run(publishRound(event.slug, round))) {
            setDraft(undefined);
        }
    };
    const choice = draft && { stage: draft.stage, size: draft.size };

    return (
        <>
            {step === 'done' && <p>The final has been played: finish the tournament above.</p>}
            {!draft && step === 'swiss' && (
                <>
                    <p>
                        The organised play rules have {suggestedRounds(started)} rounds for{' '}
                        {started} players{started > 16 && ', and then a top cut'}.
                    </p>
                    <div className='event-actions'>
                        <Button
                            variant='success'
                            disabled={busy}
                            onClick={() => pair({ stage: 'swiss' })}
                        >
                            Pair round {rounds.length + 1}
                        </Button>
                        {rounds.length > 0 &&
                            cutSizes(playing).map((size) => (
                                <Button
                                    key={size}
                                    disabled={busy}
                                    onClick={() => pair({ stage: 'cut', size })}
                                >
                                    Start a top {size} cut
                                </Button>
                            ))}
                    </div>
                </>
            )}
            {!draft && step === 'cut' && (
                <Button variant='success' disabled={busy} onClick={() => pair({ stage: 'cut' })}>
                    Pair the next round of the top cut
                </Button>
            )}
            {draft && (
                <>
                    <Draft
                        draft={draft}
                        busy={busy}
                        onChange={setDraft}
                        onPublish={publish}
                        onCancel={() => setDraft(undefined)}
                    />
                    {draft.stage === 'swiss' && (
                        <Button disabled={busy} onClick={() => pair(choice)}>
                            Pair again
                        </Button>
                    )}
                </>
            )}
            {[...rounds].reverse().map((round) => (
                <Round
                    key={`${round.number} ${round.deadline}`}
                    event={event}
                    round={round}
                    busy={busy}
                    run={run}
                />
            ))}
        </>
    );
};

export default ManageRounds;
