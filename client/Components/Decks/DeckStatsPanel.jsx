import React from 'react';
import { firstFiveSize, playerDiceCount } from './deckBuilder.mjs';
import { deckStats } from './deckStats.mjs';
import '../GameBoard/Die.scss';
import './DeckStatsPanel.scss';

const capitalise = (text) => text.charAt(0).toUpperCase() + text.slice(1);
// one decimal place, but whole numbers without it
const format = (number) => `${Number(number.toFixed(1))}`;

const StatTile = ({ title, total, unit, children }) => (
    <div className='deck-stat-tile'>
        <div className='deck-stat-title'>{title}</div>
        {total !== undefined && (
            <div>
                <span className='deck-stat-total'>{format(total)}</span> {unit}
            </div>
        )}
        {children}
    </div>
);

/**
 * The sum behind a tile's headline, a line for each part.
 * @param {object} props
 * @param {{ label: string, value: number, minus?: boolean, result?: boolean }[]} props.rows
 * minus is for dice taken off, and result for the line under the sum's rule
 */
const StatSum = ({ rows }) => (
    <table className='deck-stat-sum'>
        <tbody>
            {rows.map(({ label, value, minus, result }) => (
                <tr key={label} className={result ? 'deck-stat-result' : undefined}>
                    <th scope='row'>{label}</th>
                    <td>
                        {minus && '\u2212'}
                        {format(value)}
                    </td>
                </tr>
            ))}
        </tbody>
    </table>
);

/**
 * What a player's deck costs in dice: round one, later rounds, by magic, and its cost curve.
 * @param {object} props
 * @param {object} props.deck a hydrated deck
 */
const DeckStatsPanel = ({ deck }) => {
    const stats = deckStats(deck);
    if (!stats) {
        return <div className='deck-stats'>This deck has no cards yet.</div>;
    }

    const { roundOne, perRound, open, spread, sides, curve } = stats;
    const spreadTop = Math.max(...spread.magics.flatMap((row) => [row.need, row.dice]), 1);
    const sidesTop = Math.max(...sides.levels.map((row) => row.play + row.use), 1);
    const curveTop = Math.max(...curve.map((column) => column.count), 1);
    const cardsName = roundOne ? `other ${stats.drawnCount} cards` : 'whole deck';
    const diceUnit = `of ${playerDiceCount} dice`;
    // the costs paid every round, leaving out those the deck doesn't have
    const repeating = [
        { label: "First five's ready spells", value: perRound.use },
        { label: `${stats.phoenixborn}'s ability`, value: perRound.phoenixborn }
    ].filter((row) => row.value > 0);
    // fewer than five only while the deck is being built
    const cardsDrawn = Math.min(firstFiveSize, stats.drawnCount);
    const percent = (value, top) => `${(value / top) * 100}%`;

    return (
        <div className='deck-stats'>
            <div className='deck-stat-tiles'>
                {roundOne ? (
                    <StatTile title='Round 1: first five' total={roundOne.total} unit={diceUnit}>
                        <StatSum
                            rows={[{ label: 'Play the five', value: roundOne.play }, ...repeating]}
                        />
                    </StatTile>
                ) : (
                    <StatTile title='Round 1: first five'>
                        <div className='deck-stat-detail'>
                            Set all of the first five to see their cost ({stats.firstFiveCount}/
                            {firstFiveSize} set). Until then the figures here are for the whole
                            deck, without the use of ready spells.
                        </div>
                    </StatTile>
                )}
                {open ? (
                    <StatTile
                        title='Each later round'
                        // rounded down, so it only says all of them when it is all of them
                        total={cardsDrawn > 0 ? Math.floor(open.cards * 10) / 10 : undefined}
                        unit={`of ${cardsDrawn} cards affordable on average`}
                    >
                        <StatSum
                            rows={[
                                { label: 'Dice', value: playerDiceCount },
                                ...repeating.map((row) => ({ ...row, minus: true })),
                                { label: 'Open dice for cards', value: open.dice, result: true },
                                ...(cardsDrawn > 0
                                    ? [
                                          {
                                              label: `All ${cardsDrawn} cards would take`,
                                              value: stats.averageCost * cardsDrawn
                                          }
                                      ]
                                    : [])
                            ]}
                        />
                    </StatTile>
                ) : (
                    <StatTile title='Each later round' total={perRound.total} unit={diceUnit}>
                        <StatSum
                            rows={[
                                { label: `Play ${firstFiveSize} cards`, value: perRound.play },
                                ...repeating
                            ]}
                        />
                    </StatTile>
                )}
            </div>

            <div className='basic-title'>Dice spread</div>
            <table className='deck-stat-spread'>
                <thead>
                    <tr>
                        <th scope='col'>Magic</th>
                        <th scope='col' aria-hidden='true'></th>
                        <th scope='col'>Needs</th>
                        <th scope='col'>Dice</th>
                    </tr>
                </thead>
                <tbody>
                    {spread.magics.map(({ magic, need, dice }) => (
                        <tr key={magic}>
                            <th scope='row'>
                                <span className={`deck-stat-die ${magic}`}>
                                    <span className={`phg-${magic}-power`} />
                                </span>
                                {capitalise(magic)}
                            </th>
                            <td
                                className='deck-stat-bar-cell'
                                aria-hidden='true'
                                title={`${capitalise(magic)}: needs ${format(
                                    need
                                )} a round, the deck has ${dice}`}
                            >
                                <div className='deck-stat-track'>
                                    <div
                                        className='deck-stat-bar'
                                        style={{ width: percent(need, spreadTop) }}
                                    />
                                    <div
                                        className='deck-stat-marker'
                                        style={{ left: percent(dice, spreadTop) }}
                                    />
                                </div>
                            </td>
                            <td>{format(need)}</td>
                            <td>{dice}</td>
                        </tr>
                    ))}
                    {spread.flexible > 0 && (
                        <tr>
                            <th scope='row' colSpan={2}>
                                Either of two magics
                            </th>
                            <td>{format(spread.flexible)}</td>
                            <td></td>
                        </tr>
                    )}
                    {spread.basic > 0 && (
                        <tr>
                            <th scope='row' colSpan={2}>
                                Basic (any dice)
                            </th>
                            <td>{format(spread.basic)}</td>
                            <td></td>
                        </tr>
                    )}
                </tbody>
            </table>
            <div className='deck-stat-detail'>
                Bars show the dice each later round needs; the white line is the dice in the deck.
            </div>

            <div className='basic-title'>Dice sides: whole deck</div>
            <div
                className='deck-stat-power'
                title={sides.power.cards.map((c) => `${c.count} ${c.name}`).join('\n')}
            >
                <span className='deck-stat-total'>{Math.round(sides.power.percent)}%</span> of cards
                need a power side ({sides.power.count} of {sides.cardCount}):{' '}
                <b>{sides.power.hunger}</b>
            </div>
            <table className='deck-stat-spread'>
                <thead>
                    <tr>
                        <th scope='col'>Side</th>
                        <th scope='col' aria-hidden='true'></th>
                        <th scope='col'>Play</th>
                        <th scope='col'>Use</th>
                    </tr>
                </thead>
                <tbody>
                    {sides.levels.map(({ level, play, use }) => (
                        <tr key={level}>
                            <th scope='row'>{capitalise(level)}</th>
                            <td className='deck-stat-bar-cell' aria-hidden='true'>
                                <div className='deck-stat-track'>
                                    <div
                                        className='deck-stat-bar'
                                        style={{ width: percent(play + use, sidesTop) }}
                                    />
                                </div>
                            </td>
                            <td>{play}</td>
                            <td>{use}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <div className='deck-stat-detail'>
                Dice in the costs of every card: to play them, and to use ready spells and the
                Phoenixborn&apos;s ability once each.
            </div>

            <div className='basic-title'>Card costs: {cardsName}</div>
            <div className='deck-stat-curve'>
                {curve.map(({ label, count, cards }) => (
                    <div
                        key={label}
                        className='deck-stat-column'
                        title={cards.map((c) => `${c.count} ${c.name}`).join('\n')}
                    >
                        <div className='deck-stat-column-plot'>
                            <div>{count}</div>
                            <div
                                className='deck-stat-column-bar'
                                style={{ height: `${(count / curveTop) * 80}px` }}
                            />
                        </div>
                        <div className='deck-stat-column-label'>{label}</div>
                    </div>
                ))}
            </div>
            <div className='deck-stat-detail'>
                Dice to play each card, {stats.averageCost.toFixed(2)} on average.
                {stats.hasXCost && ' Costs of X count as 0 in the totals.'}
            </div>
            <div className='deck-stat-detail'>
                These are estimates. They leave out dice gained from effects, and the use of ready
                spells drawn later.
                {stats.repeats.length > 0 &&
                    ` Abilities that can be used again in a round are counted once: ${stats.repeats.join(', ')}.`}
            </div>
        </div>
    );
};

DeckStatsPanel.displayName = 'DeckStatsPanel';

export default DeckStatsPanel;
