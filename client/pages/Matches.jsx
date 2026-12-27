import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import dayjs from 'dayjs';
import duration from 'dayjs/plugin/duration';
import JSZip from 'jszip';
import JSZipUtils from 'jszip-utils';
import saveAs from 'file-saver';

import { loadGameReplay, loadUserGames } from '../redux/actions';
import { Link, useNavigate } from 'react-router-dom';
dayjs.extend(duration);

function urlToPromise(url) {
    return new Promise(function (resolve, reject) {
        JSZipUtils.getBinaryContent(url, function (err, data) {
            if (err) {
                reject(err);
            } else {
                resolve(data);
            }
        });
    });
}

const Matches = () => {
    const dispatch = useDispatch();
    const navigate = useNavigate();

    const games = useSelector((state) => state.games.games);
    const [term, setTerm] = useState(1);
    const [gameType, setGameType] = useState('');

    useEffect(() => {
        dispatch(loadUserGames(term, gameType));
    }, [dispatch, term, gameType]);

    const handleTermChange = (event) => {
        setTerm(event.target.value);
        event.stopPropagation();
    };

    const handleTypeChange = (event) => {
        setGameType(event.target.value);
        event.stopPropagation();
    };

    const computeWinner = (game) => {
        if (
            !game.winner ||
            game.winner === game.players[0].name ||
            game.winner === game.players[1].name
        ) {
            return game.winner;
        }

        if (game.winner === game.players[0].deck) {
            return game.players[0].name;
        }

        if (game.winner === game.players[1].deck) {
            return game.players[1].name;
        }
    };

    const gameApiRoot = `${window.location.protocol}//${window.location.host}/api/game/`;
    const computeWinnerIndex = (game) => {
        return game.winner === game.players[0].name ? 0 : 1;
    };

    const downloadFile = (game) => {
        const replayUrl = gameApiRoot + game.gameId + '/replay/';
        var zip = new JSZip();

        zip.file(game.gameId + '.replay', urlToPromise(replayUrl), { binary: true });

        // when everything has been downloaded, we can trigger the dl
        zip.generateAsync(
            {
                type: 'blob',
                compression: 'DEFLATE'
            },
            function updateCallback(metadata) {
                //respond to progress callback
            }
        ).then(
            function callback(blob) {
                // see FileSaver.js
                saveAs(blob, game.gameId + '.ashteki');

                // showMessage("done !");
            },
            function (e) {
                // showError(e);
            }
        );
        return false;
    };
    return (
        <div className='offset-sm-1 profile full-height'>
            <div className='col-md-6 inline'>
                <select className='form-control' onChange={handleTermChange} value={term}>
                    <option value='0'>All games</option>
                    <option value='1'>Last 1 month</option>
                    <option value='3'>Last 3 months</option>
                    <option value='12'>Last 12 months</option>
                </select>
            </div>
            <div className='col-md-6 inline'>
                <select className='form-control' onChange={handleTypeChange}>
                    <option value=''>All Types</option>
                    <option value='competitive'>Ranked</option>
                    <option value='casual'>Casual</option>
                    <option value='solo'>Solo</option>
                </select>
            </div>

            {games && games.length === 0 ? (
                <div>You have no recorded games.</div>
            ) : (
                <div className='table-responsive'>
                    <table className='table table-striped table-dark game-list'>
                        <thead>
                            <tr>
                                <th>Date</th>
                                <th>My Deck</th>
                                <th>Opponent</th>
                                <th>Winner</th>
                                <th className='d-none d-sm-table-cell'>Ranked</th>
                                <th className='d-none d-sm-table-cell'>Blood Pts</th>
                                <th>More</th>
                            </tr>
                        </thead>
                        <tbody>
                            {games &&
                                games.map((game) => {
                                    const startedAt = dayjs(game.startedAt);
                                    const finishedAt = dayjs(game.finishedAt);
                                    const duration = dayjs.duration(finishedAt.diff(startedAt));
                                    const winnerIndex = game.winner ? computeWinnerIndex(game) : -1;
                                    let soloLevel = '';
                                    if (game.solo && game.players[1]?.level) {
                                        soloLevel =
                                            ' (' +
                                            game.players[1]?.level +
                                            game.players[1]?.stage +
                                            ')';
                                    }

                                    return (
                                        <tr key={game.gameId}>
                                            <td>
                                                {dayjs(game.startedAt).format('YYYY-MM-DD HH:mm')}
                                                <br />
                                                <b>{game.label}</b>
                                                {game.gameType === 'competitive' && (
                                                    <div className='d-sm-none'>Ranked</div>
                                                )}
                                            </td>
                                            <td>{game.players[0].deck}</td>
                                            <td className='nowrap-sm'>
                                                {game.players[1]?.name} {soloLevel}
                                                <br />
                                                {game.players[1]?.deck}
                                            </td>
                                            <td>
                                                {computeWinner(game)}
                                                <br />({game.winReason})
                                                {winnerIndex >= 0 && (
                                                    <div className='d-sm-none'>
                                                        {game.players[winnerIndex]?.wounds} blood
                                                        pts
                                                    </div>
                                                )}
                                            </td>
                                            <td className='d-none d-sm-table-cell text-nowrap'>
                                                {game.gameType === 'competitive' ? 'Y' : ''}
                                            </td>
                                            <td className='d-none d-sm-table-cell text-nowrap'>
                                                {game.players[winnerIndex]?.wounds}
                                            </td>
                                            <td className='nowrap-sm game-links'>
                                                {game.chat && (
                                                    <a
                                                        href={gameApiRoot + game.gameId + '/chat'}
                                                        target='blank'
                                                    >
                                                        Game Chat
                                                    </a>
                                                )}
                                                {game.saveReplay && (
                                                    <>
                                                        <span className='link-separator'>
                                                            &nbsp;|&nbsp;
                                                        </span>
                                                        <a
                                                            href='#'
                                                            onClick={() => {
                                                                dispatch(
                                                                    loadGameReplay(game.gameId)
                                                                );
                                                                navigate('/');
                                                            }}
                                                        >
                                                            Load replay
                                                        </a>
                                                        <span className='link-separator'>
                                                            &nbsp;|&nbsp;
                                                        </span>
                                                        <a
                                                            href='#'
                                                            onClick={() => downloadFile(game)}
                                                        >
                                                            Download replay
                                                        </a>
                                                        {/* not against a Chimera or Dragonborn */}
                                                        {!game.players[1]?.level && (
                                                            <>
                                                                <span className='link-separator'>
                                                                    &nbsp;|&nbsp;
                                                                </span>
                                                                <Link
                                                                    to={`/games/report?gameId=${encodeURIComponent(game.gameId)}`}
                                                                >
                                                                    Game report
                                                                </Link>
                                                            </>
                                                        )}
                                                    </>
                                                )}
                                                <br />
                                                {duration.get('hours')}h {duration.get('minutes')}m
                                            </td>
                                        </tr>
                                    );
                                })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};

export default Matches;
