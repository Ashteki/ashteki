import React, { useEffect, useState } from 'react';
import './LeaguePairings.scss';
import './MyPairings.scss';

import { shallowEqual, useDispatch, useSelector } from 'react-redux';
import { getAllPairings, loadMyMatches, sendSocketMessage } from '../../redux/actions';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck } from '@fortawesome/free-solid-svg-icons';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';

const LeaguePairings = ({ onCancelClick, onPlayClick }) => {
    const dispatch = useDispatch();
    const { allPairings, user } = useSelector(
        (state) => ({
            allPairings: state.lobby.allPairings,
            user: state.account.user
        }),
        shallowEqual
    );

    const [matches, setMatches] = useState([]);

    useEffect(() => {
        dispatch(getAllPairings());
        dispatch(loadMyMatches()).then((response) => setMatches(response?.matches || []));
    }, [dispatch]);

    if (!user) {
        return null;
    }

    const handlePlayClick = (pairing) => {
        onPlayClick();
        // the lobby makes the match's game, or joins the opponent's
        dispatch(sendSocketMessage('playmatch', pairing.id));
    };

    const userIsInPairing = (name, pairing) => {
        if (
            pairing.player1 === name ||
            pairing.player2 === name ||
            name === pairing.ashtekiP1 ||
            name === pairing.ashtekiP2
        ) {
            return true;
        }
        return false;
    };

    const userIsInLeague = (league) => {
        return allPairings[league].some((p) =>
            p.pairings.some((pa) => userIsInPairing(user.username, pa))
        );
    };

    const getLeagueName = (tag) => {
        return tag === 'phx' ? 'Phoenix League' : 'First Five League';
    };

    const leagues = ['phx', 'ffl'];
    return (
        <div>
            <div>
                <div className='lobby-header'>My Matches</div>

                {matches.map((match) => (
                    <ul className='pairing-list' key={match.id}>
                        <div className='lobby-header'>
                            <Link to={`/events/${match.slug}`}>{match.name}</Link>
                        </div>
                        <li className='pairing'>
                            <div>
                                <div className='pairing-header'>
                                    {match.bye
                                        ? `Round ${match.round}: bye`
                                        : `Round ${match.round} vs ${match.opponent}`}
                                </div>
                                {match.opponentDiscord && (
                                    <div>Discord: {match.opponentDiscord}</div>
                                )}
                                {match.deadline && !match.played && (
                                    <div>
                                        Play by {dayjs(match.deadline).format('ddd D MMM, HH:mm')}
                                    </div>
                                )}
                            </div>
                            {!match.bye && !match.played && (
                                <button
                                    className='btn btn-success'
                                    onClick={() => handlePlayClick(match)}
                                >
                                    Play
                                </button>
                            )}
                            {!match.bye && match.played && (
                                <div className='check-holder'>
                                    <FontAwesomeIcon icon={faCheck} />
                                </div>
                            )}
                        </li>
                    </ul>
                ))}

                {allPairings &&
                    leagues.map((l) => {
                        const userInLeague = userIsInLeague(l);
                        return (
                            <ul className='pairing-list' key={l}>
                                <div className='lobby-header'>
                                    <Link to={`/leagues/${l}`}>{getLeagueName(l)}</Link>
                                </div>

                                {userInLeague ? (
                                    allPairings[l].map((p) => {
                                        return (
                                            <div key={p}>
                                                {p.pairings
                                                    .filter((p) =>
                                                        userIsInPairing(user.username, p)
                                                    )
                                                    .map((i) => {
                                                        const playable = !i.played && !i.bye;
                                                        return (
                                                            <li className='pairing' key={i}>
                                                                <div
                                                                    className={`decklist-entry-image ${p.tag.toLowerCase()}`}
                                                                    title='Phoenix league'
                                                                >
                                                                    <span className='visually-hidden'>
                                                                        PHX
                                                                    </span>
                                                                </div>
                                                                <div>
                                                                    <div className='pairing-header'>
                                                                        {i.bye
                                                                            ? `${i.player1}: bye`
                                                                            : `${i.player1} vs ${i.player2}`}
                                                                    </div>
                                                                    <div>
                                                                        {dayjs(p.datePaired).format(
                                                                            'DD-MMM-YYYY'
                                                                        )}
                                                                    </div>
                                                                </div>
                                                                {playable ? (
                                                                    <button
                                                                        className='btn btn-success'
                                                                        onClick={() =>
                                                                            handlePlayClick(i)
                                                                        }
                                                                    >
                                                                        Play
                                                                    </button>
                                                                ) : (
                                                                    !i.bye &&
                                                                    (i.result?.type ===
                                                                    'noresult' ? (
                                                                        <div>Given up</div>
                                                                    ) : (
                                                                        <div className='check-holder'>
                                                                            <FontAwesomeIcon
                                                                                icon={faCheck}
                                                                            />
                                                                        </div>
                                                                    ))
                                                                )}
                                                            </li>
                                                        );
                                                    })}
                                            </div>
                                        );
                                    })
                                ) : (
                                    <li className='pairing none'>
                                        <span>
                                            No pairings found.{' '}
                                            <Link to={`/leagues/${l}`}>Join the league</Link>
                                        </span>
                                    </li>
                                )}
                            </ul>
                        );
                    })}
            </div>

            <div className='text-center newgame-buttons'>
                <button className='btn btn-primary' onClick={onCancelClick}>
                    Cancel
                </button>
            </div>
        </div>
    );
};

export default LeaguePairings;
