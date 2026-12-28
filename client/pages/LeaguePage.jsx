import React, { useEffect, useState } from 'react';
import { Button } from 'react-bootstrap';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Tab, TabList, TabPanel, Tabs } from 'react-tabs';
import classNames from 'classnames';
import dayjs from 'dayjs';
import { toast } from 'react-toastify';

import AlertPanel from '../Components/Site/AlertPanel';
import EventSections from '../Components/Events/EventSections';
import GameLinks from '../Components/Events/GameLinks';
import LeagueHeader from '../Components/Events/LeagueHeader';
import LeagueNames from '../Components/Events/LeagueNames';
import { useEventChange } from '../Components/Events/useEventChange';
import { linkLeagueGame, loadLeaguePage } from '../redux/actions';
import './LeaguePage.scss';

// how many games the list shows to begin with, and adds each time
const gamesShown = 50;

const formatDate = (date) => dayjs(date).format('D MMM YYYY');
const formatTime = (date) => dayjs(date).format('D MMM YYYY, HH:mm');
const periodNames = { this: 'This month', last: 'Last month', 0: 'All time' };
const periodName = (months) => periodNames[months] || `Last ${months} months`;

const winReasons = {
    damage: 'by damage',
    concede: 'opponent conceded',
    clock: 'on time'
};

const PlayerName = ({ player, isWinner }) => {
    const username = useSelector((state) => state.account.user?.username);

    return (
        <div className={classNames('league-player', { winner: isWinner })}>
            <span className={classNames({ 'is-me': player.name === username })}>{player.name}</span>
            {isWinner && <span className='league-won'>won</span>}
            {player.phoenixborn && <div className='league-pb'>{player.phoenixborn}</div>}
        </div>
    );
};

// For organisers: the games that may be a match's, though they weren't started from it
const LinkableGames = ({ match, busy, onLink }) =>
    match.linkable.map((game) => (
        <div key={game.gameId} className='league-linkable'>
            <div className='league-possible'>
                <span className='league-none'>Possible match:</span>
                <GameLinks game={game} />
            </div>
            {/* games from before 28 December 2026 have no name */}
            {game.name && <div className='league-game-name'>{game.name}</div>}
            <div className='league-pb'>
                {formatTime(game.startedAt)}, {game.players.map(({ name }) => name).join(' vs ')},{' '}
                {game.winner} won
            </div>
            <Button size='sm' disabled={busy} onClick={() => onLink(match.id, game.gameId)}>
                Link this game
            </Button>
        </div>
    ));

const Match = ({ match, game, playable, busy, onLink }) => {
    const [first, second] = match.players;
    const showLinkable = onLink && match.linkable;

    return (
        <tr>
            <td>
                <PlayerName player={first} isWinner={game?.winner === first.name} />
            </td>
            <td>
                {match.bye ? (
                    <span className='league-none'>Bye</span>
                ) : (
                    <PlayerName player={second} isWinner={game?.winner === second.name} />
                )}
            </td>
            <td>
                {game && (
                    <>
                        <GameLinks game={game} />
                        <div className='league-pb'>{formatTime(game.startedAt)}</div>
                    </>
                )}
                {!game && !match.bye && !showLinkable && (
                    <span className='league-none'>
                        {match.givenUp ? 'Given up' : playable ? 'To play' : 'No result'}
                    </span>
                )}
                {showLinkable && <LinkableGames match={match} busy={busy} onLink={onLink} />}
            </td>
        </tr>
    );
};

// onLink is only for organisers
const Rounds = ({ rounds, games, busy, onLink }) => {
    if (!rounds.length) {
        return <div>No rounds in this period.</div>;
    }

    const gamesById = new Map(games.map((game) => [game.gameId, game]));

    return rounds.map((round, i) => (
        <details key={round.pairedAt} className='league-round' open={i === 0}>
            <summary>
                Round {round.number}
                <span className='league-date'>{formatDate(round.pairedAt)}</span>
                <span className='league-date'>
                    {round.matches.filter((match) => match.gameId).length} of{' '}
                    {round.matches.filter((match) => !match.bye).length} played
                </span>
            </summary>
            <table className='table table-striped table-dark'>
                <tbody>
                    {round.matches.map((match, j) => (
                        <Match
                            key={j}
                            match={match}
                            game={gamesById.get(match.gameId)}
                            playable={round.playable}
                            busy={busy}
                            onLink={onLink}
                        />
                    ))}
                </tbody>
            </table>
        </details>
    ));
};

const Games = ({ games }) => {
    const [shown, setShown] = useState(gamesShown);
    if (!games.length) {
        return <div>No games in this period.</div>;
    }

    return (
        <>
            <table className='table table-striped table-dark'>
                <thead>
                    <tr>
                        <th>Date</th>
                        <th>Players</th>
                        <th className='d-none d-sm-table-cell'>Won</th>
                        <th>More</th>
                    </tr>
                </thead>
                <tbody>
                    {games.slice(0, shown).map((game) => (
                        <tr key={game.gameId}>
                            <td>
                                {formatDate(game.startedAt)}
                                {game.round && <div className='league-pb'>Round {game.round}</div>}
                            </td>
                            <td>
                                <div className='league-players'>
                                    {game.players.map((player) => (
                                        <PlayerName
                                            key={player.name}
                                            player={player}
                                            isWinner={game.winner === player.name}
                                        />
                                    ))}
                                </div>
                            </td>
                            <td className='d-none d-sm-table-cell'>
                                {winReasons[game.winReason] || game.winReason}
                            </td>
                            <td>
                                <GameLinks game={game} />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            {games.length > shown && (
                <button className='btn btn-primary' onClick={() => setShown(shown + gamesShown)}>
                    Show more ({games.length - shown} left)
                </button>
            )}
        </>
    );
};

// The column the standings are in order of comes first: games played for FFL, wins for PHX
const Standings = ({ tag, standings }) => {
    const playedFirst = tag === 'ffl';

    if (!standings.length) {
        return <div>No games in this period.</div>;
    }

    return (
        <table className='table table-striped table-dark'>
            <thead>
                <tr>
                    <th>Player</th>
                    {playedFirst && <th>Played</th>}
                    <th>Wins</th>
                    {!playedFirst && <th>Played</th>}
                    <th>Win rate</th>
                </tr>
            </thead>
            <tbody>
                {standings.map((player) => (
                    <tr key={player.name}>
                        <td>
                            <PlayerName player={player} />
                        </td>
                        {playedFirst && <td>{player.played}</td>}
                        <td>{player.wins}</td>
                        {!playedFirst && <td>{player.played}</td>}
                        <td>{Math.round((player.wins / player.played) * 100)}%</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
};

// A league's rounds, games and standings (/leagues/phx?year=... and /leagues/ffl?months=...)
const LeaguePage = () => {
    const dispatch = useDispatch();
    const { tag } = useParams();
    const [searchParams, setSearchParams] = useSearchParams();
    const year = searchParams.get('year');
    const months = searchParams.get('months');
    const [league, setLeague] = useState();
    const [failed, setFailed] = useState(false);
    const [changes, setChanges] = useState(0); // loads the page again after each one
    const [busy, change] = useEventChange();
    const canLink = useSelector((state) => !!state.account.user?.permissions?.canManageTournaments);

    useEffect(() => {
        let current = true;
        setFailed(false);
        const load = async () => {
            const choice = { ...(year && { year }), ...(months && { months }) };
            const response = await dispatch(loadLeaguePage(tag, choice));
            if (current) {
                setLeague(response?.success ? response : undefined);
                setFailed(!response?.success);
            }
        };
        load();

        return () => {
            current = false;
        };
    }, [dispatch, tag, year, months, changes]);

    const handleLinkGame = async (matchId, gameId) => {
        if (await change(linkLeagueGame(tag, matchId, gameId))) {
            toast.success('The game is linked to its match');
            setChanges((count) => count + 1);
        }
    };

    const event = league?.event;
    // the league shown until the next one has loaded is not this one
    const isLoaded = event?.tag === tag;

    return (
        <div className='full-height'>
            <div className='lobby-card league-page'>
                <EventSections />
                <LeagueHeader tag={tag} />
                {failed && <AlertPanel type='danger' message='This league could not be loaded.' />}
                {!failed && !isLoaded && <div>Loading league...</div>}
                {!failed && isLoaded && (
                    <>
                        {event.years ? (
                            <select
                                className='form-control league-period'
                                aria-label='Year'
                                value={event.year}
                                onChange={(e) => setSearchParams({ year: e.target.value })}
                            >
                                {event.years.map((choice) => (
                                    <option key={choice} value={choice}>
                                        {choice}
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <select
                                className='form-control league-period'
                                aria-label='Period'
                                value={event.months}
                                onChange={(e) => setSearchParams({ months: e.target.value })}
                            >
                                {event.periods.map((choice) => (
                                    <option key={choice} value={choice}>
                                        {periodName(choice)}
                                    </option>
                                ))}
                            </select>
                        )}
                        {league.tournaments.length > 0 && (
                            <p>
                                Tournaments for its players:{' '}
                                {league.tournaments.map(({ slug, name }, i) => (
                                    <React.Fragment key={slug}>
                                        {i > 0 && ', '}
                                        <Link to={`/events/${slug}`}>{name}</Link>
                                    </React.Fragment>
                                ))}
                            </p>
                        )}
                        <Tabs>
                            <TabList>
                                <Tab>Pairings</Tab>
                                <Tab>Games Played</Tab>
                                <Tab>Standings</Tab>
                                {canLink && <Tab>Names</Tab>}
                            </TabList>
                            <TabPanel>
                                <Rounds
                                    key={`${tag} ${event.year}`}
                                    rounds={league.rounds}
                                    games={[...league.games, ...league.laterGames]}
                                    busy={busy}
                                    onLink={canLink ? handleLinkGame : undefined}
                                />
                            </TabPanel>
                            <TabPanel>
                                <Games games={league.games} />
                            </TabPanel>
                            <TabPanel>
                                <Standings tag={tag} standings={league.standings} />
                            </TabPanel>
                            {canLink && (
                                <TabPanel>
                                    <LeagueNames tag={tag} />
                                </TabPanel>
                            )}
                        </Tabs>
                    </>
                )}
            </div>
        </div>
    );
};

LeaguePage.displayName = 'LeaguePage';

export default LeaguePage;
