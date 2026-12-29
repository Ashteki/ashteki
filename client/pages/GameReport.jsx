import React, { useEffect, useMemo, useState } from 'react';
import { Button } from 'react-bootstrap';
import { useDispatch, useSelector } from 'react-redux';

import AlertPanel from '../Components/Site/AlertPanel.jsx';
import GameReportChart, {
    formatNumber,
    formatSigned
} from '../Components/GameReport/GameReportChart';
import { gameReport, swingSize } from '../gameReport.mjs';
import { loadReportReplay } from '../redux/actions';
import './GameReport.scss';

const allLayers = [
    {
        id: 'life',
        title: 'Life',
        kind: 'lines',
        height: 180,
        least: 10,
        values: (turn) => turn.life
    },
    {
        id: 'advantage',
        title: 'Total resource advantage (dice)',
        kind: 'advantage',
        height: 130,
        least: 4,
        values: (turn) => [turn.advantage]
    },
    {
        id: 'dice',
        title: 'Unspent dice advantage',
        kind: 'advantage',
        height: 110,
        least: 4,
        values: (turn) => [turn.diceAdvantage]
    },
    {
        id: 'board',
        title: 'Battlefield value (dice)',
        kind: 'lines',
        height: 110,
        least: 4,
        values: (turn) => turn.board
    },
    {
        id: 'attacks',
        title: 'Attacking units',
        kind: 'pairs',
        height: 80,
        least: 2,
        values: (turn) =>
            [0, 1].map((player) =>
                turn.attacks.reduce(
                    (sum, attack) => sum + (attack.player === player ? attack.units.length : 0),
                    0
                )
            )
    }
];

const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '–');
const ratio = (part, whole) => (whole ? (part / whole).toFixed(2) : '–');

// each row's figure for a player, given their opponent, and whether it's part of the row above
// (the efficiency rows are also shown above the charts)
const efficiency = {
    title: 'Efficiency',
    rows: [
        ['Dice spent', (p) => p.diceSpent],
        ['Cards played', (p) => p.cardsPlayed],
        ['Cards and dice meditated', (p) => p.meditated],
        ['Damage and healing per die', (p) => ratio(p.damage + p.healing, p.diceSpent)],
        ['Damage and healing per card', (p) => ratio(p.damage + p.healing, p.cardsPlayed)]
    ]
};

const summary = [
    {
        title: 'Life',
        rows: [
            ['Blood points', (p, o) => o.startLife - o.finalLife],
            ['Damage dealt to the Phoenixborn', (p) => p.damage],
            ['from attacks', (p) => percent(p.attackDamage, p.damage), true],
            ["from the opponent's fatigue", (p, o) => percent(o.fatigue, p.damage), true],
            ['while in control', (p) => percent(p.damageInControl, p.damage), true],
            ['Healing', (p) => p.healing]
        ]
    },
    {
        title: 'Battlefield, in dice',
        rows: [
            ['Units and alterations put into play', (p) => formatNumber(p.played)],
            ['Lost to attacks', (p) => formatNumber(p.lostToAttacks)],
            ['Lost to spells and abilities', (p) => formatNumber(p.lostToEffects)],
            ['Carried between rounds', (p) => formatNumber(p.carried)]
        ]
    },
    efficiency,
    {
        title: 'Tempo',
        rows: [
            ['Attacks', (p) => p.attacks],
            ['Attacking units', (p) => p.attackers],
            ['Turns in control', (p) => p.turnsInControl]
        ]
    }
];

function turnStory(turn, players) {
    const parts = [];
    turn.damage.forEach((damage, i) => {
        if (damage) {
            const other = players[1 - i];
            parts.push(`${other.name} loses ${damage} life (${turn.life[1 - i]} left)`);
        }
    });
    turn.healing.forEach((healing, i) => {
        if (healing) {
            parts.push(`${players[i].name} heals ${healing} (${turn.life[i]} left)`);
        }
    });
    turn.attacks.forEach((attack) =>
        parts.push(`${players[attack.player].name} attacks with ${attack.units.join(', ')}`)
    );
    [
        ['unspent dice', turn.diceAdvantage],
        ['battlefield value', turn.boardAdvantage]
    ].forEach(([what, advantage]) =>
        parts.push(
            advantage
                ? `${players[advantage > 0 ? 0 : 1].name} leads on ${what} by ${formatNumber(Math.abs(advantage))}`
                : `Even on ${what}`
        )
    );
    return parts.join('. ') + '.';
}

// The story of a game that has a replay, turn by turn (/games/report?gameId=...)
function GameReport({ gameId }) {
    const dispatch = useDispatch();
    const cards = useSelector((state) => state.cards.cards);
    const [replay, setReplay] = useState();
    const [failed, setFailed] = useState(false);
    const [layers, setLayers] = useState(['life', 'advantage']);
    const [selected, setSelected] = useState(null);
    const hasToken = useSelector((state) => !!state.auth.token);

    useEffect(() => {
        if (!gameId) {
            return;
        }

        let current = true;
        setReplay(undefined);
        setFailed(false);
        setSelected(null);
        const load = async () => {
            const response = await dispatch(loadReportReplay(gameId, hasToken));
            if (current) {
                setReplay(response?.replay);
                setFailed(!response?.replay);
            }
        };
        load();

        return () => {
            current = false;
        };
    }, [gameId, hasToken, dispatch]);

    const hasCards = Object.keys(cards || {}).length > 0;
    const report = useMemo(
        () => (replay && hasCards ? gameReport(replay, cards) : undefined),
        [replay, cards, hasCards]
    );

    if (!gameId || failed) {
        return <AlertPanel type='error' message='The replay of this game could not be loaded.' />;
    }

    if (report === undefined) {
        return <div>Loading game...</div>;
    }

    if (!report) {
        return (
            <AlertPanel
                type='info'
                message='There is no report for this game. It needs a replay of a game between two decks, not one against a Chimera or Dragonborn.'
            />
        );
    }

    const { players, turns, result } = report;
    const toggleLayer = (id) =>
        setLayers((shown) =>
            shown.includes(id) ? shown.filter((layer) => layer !== id) : [...shown, id]
        );
    const turn = selected === null ? null : turns[selected];

    return (
        <div className='lobby-card game-report'>
            <div className='lobby-header'>Game report</div>
            <div className='report-players'>
                {players.map((player, i) => (
                    <div key={player.name} className='report-player'>
                        <span className={`swatch ${i ? 'second' : 'first'}`} />
                        <div>
                            <strong>{player.name}</strong>
                            {i === 0 && ' (went first)'}
                            <div>{player.phoenixborn}</div>
                        </div>
                    </div>
                ))}
                <div className='report-result'>
                    {result ? (
                        <>
                            <strong>{players[result.winner].name} wins</strong>
                            <div>
                                Round {result.round}
                                {result.turn > 0 && `, turn ${result.turn}`}
                                {result.conceded && ', by concession'}
                            </div>
                        </>
                    ) : (
                        'The replay has no winner'
                    )}
                </div>
            </div>

            <dl className='report-highlights'>
                {efficiency.rows.map(([label, figure]) => (
                    <div key={label}>
                        <dt>{label}</dt>
                        {players.map((player, i) => (
                            <dd key={player.name} title={player.name}>
                                <span className={`swatch ${i ? 'second' : 'first'}`} />
                                <span className='visually-hidden'>{player.name}: </span>
                                {figure(player, players[1 - i])}
                            </dd>
                        ))}
                    </div>
                ))}
            </dl>

            <div className='report-layers' role='group' aria-label='Charts to show'>
                {allLayers.map(({ id, title }) => (
                    <Button
                        key={id}
                        size='sm'
                        variant={layers.includes(id) ? 'primary' : 'dark'}
                        aria-pressed={layers.includes(id)}
                        onClick={() => toggleLayer(id)}
                    >
                        {title}
                    </Button>
                ))}
            </div>
            <div className='report-legend'>
                {players.map((player, i) => (
                    <span key={player.name}>
                        <span className={`swatch ${i ? 'second' : 'first'}`} />
                        {player.name}
                    </span>
                ))}
                <span>
                    <span className='swatch even' />
                    Even or split
                </span>
                <span>
                    <span className='swatch swing' />
                    Advantage swung by {swingSize} or more
                </span>
            </div>

            <div className='report-main'>
                <GameReportChart
                    report={report}
                    layers={allLayers.filter(({ id }) => layers.includes(id))}
                    selected={selected}
                    onSelect={setSelected}
                />
                <div className='report-log'>
                    <div className='report-log-header'>
                        <Button
                            size='sm'
                            variant='dark'
                            aria-label='Previous turn'
                            disabled={!selected}
                            onClick={() => setSelected(selected - 1)}
                        >
                            ‹
                        </Button>
                        <strong>{turn ? `Log of ${turn.label}` : 'Turn log'}</strong>
                        <Button
                            size='sm'
                            variant='dark'
                            aria-label='Next turn'
                            disabled={selected === turns.length - 1}
                            onClick={() => setSelected(selected === null ? 0 : selected + 1)}
                        >
                            ›
                        </Button>
                    </div>
                    <div className='report-log-lines'>
                        {turn
                            ? turn.log.map((line, i) => <div key={i}>{line}</div>)
                            : 'Click a turn on the chart to see its log.'}
                    </div>
                </div>
            </div>

            <details>
                <summary>How to read the charts</summary>
                <p>
                    Each column is a turn of both players: R1.3 is the third turn of round one. The
                    figures are those at the end of it.
                </p>
                <ul>
                    <li>
                        <b>Battlefield value</b> is what the units in play and their alterations
                        cost in dice. A conjuration counts as what it costs to make one, which for
                        some is an estimate. An alteration played by the opponent counts against the
                        unit.
                    </li>
                    <li>
                        <b>Total resource advantage</b> adds the leads in unspent dice and in
                        battlefield value. Bars go up when {players[0].name} is ahead and down when{' '}
                        {players[1].name} is.
                    </li>
                    <li>
                        <b>The strip</b> under the charts names the situation, in the colour of the
                        player who is better off. Dominant position: ahead in both dice and
                        battlefield. Committed advantage: ahead on the battlefield, even on dice.
                        Unrealized advantage: ahead on dice, even on the battlefield. Split: each
                        leads in one. Parity: even in both, and comfortable for the player with more
                        life. &ldquo;With compensation&rdquo; means the leader is 6 or more life
                        behind.
                    </li>
                </ul>
            </details>

            <h2 className='report-heading'>Game summary</h2>
            <table className='report-summary'>
                <thead>
                    <tr>
                        <td></td>
                        {players.map((player, i) => (
                            <th key={player.name}>
                                <span className={`swatch ${i ? 'second' : 'first'}`} />
                                {player.name}
                            </th>
                        ))}
                    </tr>
                </thead>
                {summary.map(({ title, rows }) => (
                    <tbody key={title}>
                        <tr>
                            <th colSpan='3'>{title}</th>
                        </tr>
                        {rows.map(([label, figure, isPart]) => (
                            <tr key={label}>
                                <td className={isPart ? 'part' : undefined}>{label}</td>
                                <td>{figure(players[0], players[1])}</td>
                                <td>{figure(players[1], players[0])}</td>
                            </tr>
                        ))}
                    </tbody>
                ))}
            </table>

            <h2 className='report-heading'>Game narrative</h2>
            {turns.map((entry, i) => (
                <div key={entry.label} className={`report-turn${entry.isSwing ? ' swing' : ''}`}>
                    <button type='button' onClick={() => setSelected(i)} title='Show the log'>
                        {entry.label}
                    </button>
                    <div>
                        {turnStory(entry, players)}{' '}
                        <em>
                            {entry.situation.leader !== null &&
                                `${players[entry.situation.leader].name}: `}
                            {entry.situation.label}
                            {entry.situation.compensated && ', with compensation'}.
                        </em>
                        {entry.isSwing && (
                            <>
                                {' '}
                                Advantage swung {formatSigned(Math.abs(entry.swing))} towards{' '}
                                {players[entry.swing > 0 ? 0 : 1].name}.
                            </>
                        )}
                    </div>
                </div>
            ))}

            <p className='report-credit'>
                Based on{' '}
                <a
                    href='https://schmendrix.github.io/Ashes-game-story/'
                    target='_blank'
                    rel='noreferrer'
                >
                    Schmendrix&apos;s Vermillion Ashes Game Report
                </a>
                .
            </p>
        </div>
    );
}

export default GameReport;
