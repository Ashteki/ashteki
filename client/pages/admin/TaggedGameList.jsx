import React from 'react';
import { useSelector } from 'react-redux';
import { winnerIndex as findWinnerIndex, winnerName } from '../../gameWinner.mjs';
import dayjs from 'dayjs';
import duration from 'dayjs/plugin/duration';
dayjs.extend(duration);

const TaggedGameList = () => {
    const taggedGames = useSelector((state) => state.games.taggedGames);

    const gameApiRoot = `${window.location.protocol}//${window.location.host}/api/game/`;

    return taggedGames && taggedGames.length === 0 ? (
        <div>No matching games.</div>
    ) : (
        <table className='table table-striped table-dark'>
            <thead>
                <tr>
                    <th>Date</th>
                    <th>Player 1</th>
                    <th>Pb 1</th>
                    <th>Player 2</th>
                    <th>Pb 2</th>
                    <th>Winner</th>
                    <th>Reason</th>
                    <th>BP</th>
                    <th>Paired?</th>
                    <th>details</th>
                </tr>
            </thead>
            <tbody>
                {taggedGames &&
                    taggedGames.map((game) => {
                        const startedAt = dayjs(game.startedAt);
                        const finishedAt = dayjs(game.finishedAt);
                        const duration = dayjs.duration(finishedAt.diff(startedAt));

                        const winnerIndex = findWinnerIndex(game);

                        return (
                            <tr key={game.gameId}>
                                <td>
                                    {dayjs(game.startedAt).format('YYYY-MM-DD HH:mm')}
                                    <br />
                                    {game.label}
                                </td>
                                <td>{game.players[0]?.name}</td>
                                <td>{game.players[0]?.deck}</td>
                                <td style={{ whiteSpace: 'nowrap' }}>{game.players[1]?.name}</td>
                                <td>{game.players[1]?.deck}</td>
                                <td>{winnerName(game)}</td>
                                <td>{game.winReason}</td>
                                <td style={{ whiteSpace: 'nowrap' }}>
                                    {game.players[winnerIndex]?.wounds}
                                </td>
                                <td>{game.pairing ? 'Yes' : 'No'}</td>
                                <td style={{ whiteSpace: 'nowrap' }}>
                                    <a href={gameApiRoot + game.gameId} download={true}>
                                        {duration.get('hours')}h {duration.get('minutes')}m
                                    </a>
                                </td>
                            </tr>
                        );
                    })}
            </tbody>
        </table>
    );
};

export default TaggedGameList;
