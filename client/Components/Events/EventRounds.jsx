import React from 'react';
import { Button } from 'react-bootstrap';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import dayjs from 'dayjs';

import { playerStatusText } from '../../eventText.mjs';
import { resultText, roundName } from '../../tournamentRounds.mjs';
import GameLinks from './GameLinks';

const formatTime = (date) => dayjs(date).format('ddd D MMM, HH:mm');

const roundNote = ({ deadline, closedAt }) => {
    if (closedAt) {
        return 'Closed';
    }

    return deadline ? `Play by ${formatTime(deadline)}` : 'Open';
};

export const PlayerCell = ({ name, winner }) => {
    const username = useSelector((state) => state.account.user?.username);

    return (
        <span
            className={classNames({
                'event-winner': !!name && name === winner,
                'event-is-me': name === username
            })}
        >
            {name}
        </span>
    );
};

const Match = ({ match, isOpen }) => {
    const navigate = useNavigate();
    const { id, players, bye, isMine, result } = match;
    const canPlay = isMine && isOpen && !bye && !result;

    return (
        <tr>
            {[0, 1].map((i) => (
                <td key={i}>
                    <PlayerCell name={players[i]} winner={bye ? undefined : result?.winner} />
                </td>
            ))}
            <td>
                {canPlay ? (
                    <Button
                        size='sm'
                        variant='success'
                        // the home screen asks the lobby for the match's game (GameLobby.jsx)
                        onClick={() => navigate('/', { state: { playMatch: id } })}
                    >
                        Play
                    </Button>
                ) : (
                    resultText(match, isOpen)
                )}
                {result?.gameId && (
                    <GameLinks
                        game={{
                            gameId: result.gameId,
                            players: players.map((name) => ({ name })),
                            hasReplay: true,
                            hasDecks: true
                        }}
                    />
                )}
            </td>
        </tr>
    );
};

// A tournament's rounds, the latest first
export const EventRounds = ({ rounds, isRunning }) =>
    [...rounds].reverse().map((round, i) => (
        <details key={round.number} className='event-round' open={i === 0}>
            <summary>
                {roundName(round)} <span className='event-note'>{roundNote(round)}</span>
            </summary>
            <table className='table table-striped table-dark'>
                <tbody>
                    {round.matches.map((match) => (
                        <Match
                            key={match.players[0]}
                            match={match}
                            isOpen={isRunning && !round.closedAt}
                        />
                    ))}
                </tbody>
            </table>
        </details>
    ));

export const EventStandings = ({ standings, cutSize }) => (
    <>
        <table className='table table-striped table-dark'>
            <thead>
                <tr>
                    <th>#</th>
                    <th>Player</th>
                    <th>Won</th>
                    <th>Lost</th>
                    <th title="Opponents' wins">Opp. wins</th>
                    <th>Blood points</th>
                </tr>
            </thead>
            <tbody>
                {standings.map((row, i) => (
                    <tr key={row.username}>
                        <td>{i + 1}</td>
                        <td>
                            <PlayerCell name={row.username} />
                            {row.status !== 'registered' && (
                                <div className='event-note'>{playerStatusText[row.status]}</div>
                            )}
                            {row.cutWins !== undefined && (
                                <div className='event-note'>
                                    Top {cutSize}, won {row.cutWins}
                                </div>
                            )}
                        </td>
                        <td>{row.wins}</td>
                        <td>{row.losses}</td>
                        <td>{row.opponentWins}</td>
                        <td>{row.bloodPoints}</td>
                    </tr>
                ))}
            </tbody>
        </table>
        <p className='event-note'>
            Ties go by who won their match (when two are tied), then the opponents&apos; wins and
            blood points.
            {cutSize && ' The figures are from the Swiss rounds.'}
        </p>
    </>
);
