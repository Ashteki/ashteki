import React, { useState } from 'react';
import useElementSize from '../GameBoard/useElementSize';

const left = 34;
const right = 12;
const minColumn = 22;
const maxBar = 24;
const titleHeight = 24;
const stripHeight = 24;
// below each chart, inside its panel, and between the panels
const panelPadding = 10;
const panelGap = 8;
const axisHeight = 22;

const sides = ['first', 'second'];

const formatNumber = (value) => String(Math.round(value * 10) / 10);
const formatSigned = (value) => (value > 0 ? '+' : '') + formatNumber(value);

/** Round numbers for an axis from low to high, about five of them. */
function ticksFor(low, high) {
    const step = [1, 2, 5, 10, 20, 50].find((size) => (high - low) / size <= 5) || 100;
    const ticks = [];
    for (let tick = Math.ceil(low / step) * step; tick <= high; tick += step) {
        ticks.push(tick);
    }
    return ticks;
}

// a bar from the zero line, with its far end rounded
function barPath(x, width, zero, end) {
    const radius = Math.min(4, width / 2, Math.abs(end - zero));
    const back = end < zero ? radius : -radius;
    return (
        `M${x},${zero}V${end + back}Q${x},${end} ${x + radius},${end}` +
        `H${x + width - radius}Q${x + width},${end} ${x + width},${end + back}V${zero}Z`
    );
}

/**
 * The charts of a game, one above the other over the same turns. Each has its own scale.
 * @param {{ report: Object, layers: Object[], selected: number | null, onSelect: Function }} props
 *   report is from gameReport.mjs; layers are the charts to show
 */
const GameReportChart = ({ report, layers, selected, onSelect }) => {
    const [element, setElement] = useState(null);
    const [hovered, setHovered] = useState(null);
    const size = useElementSize(element, true);
    const { players, turns } = report;

    const width = Math.max(size?.width || 0, left + right + turns.length * minColumn);
    const column = (width - left - right) / turns.length;
    const middle = (i) => left + column * (i + 0.5);

    let y = 0;
    const panels = layers.map((layer) => {
        const values = turns.flatMap(layer.values);
        const boxTop = y;
        const top = boxTop + titleHeight;
        const bottom = top + layer.height;
        let high = Math.max(...values, layer.least);
        let low = 0;
        if (layer.kind === 'advantage') {
            high = Math.max(high, -Math.min(...values));
            low = -high;
        }
        const at = (value) => bottom - ((value - low) / (high - low)) * layer.height;
        y = bottom + panelPadding + panelGap;
        return { ...layer, boxTop, top, bottom, at, ticks: ticksFor(low, high) };
    });
    const stripTop = y;
    const height = stripTop + stripHeight + axisHeight;

    // neighbouring turns with the same situation share one label
    const runs = [];
    turns.forEach(({ situation }, i) => {
        const run = runs[runs.length - 1];
        if (run?.label === situation.label && run.leader === situation.leader) {
            run.end = i;
        } else {
            runs.push({ label: situation.label, leader: situation.leader, start: i, end: i });
        }
    });

    const renderLines = (panel) =>
        sides.map((side, player) => {
            const points = turns.map((turn, i) => [
                middle(i),
                panel.at(panel.values(turn)[player])
            ]);
            const [endX, endY] = points[points.length - 1];
            return (
                <g key={side} className={side}>
                    <polyline className='line' points={points.map((p) => p.join(',')).join(' ')} />
                    <circle className='dot' cx={endX} cy={endY} r='5' />
                </g>
            );
        });

    const renderAdvantage = (panel) =>
        turns.map((turn, i) => {
            const [value] = panel.values(turn);
            const bar = Math.min(maxBar, column * 0.7);
            return value ? (
                <path
                    key={turn.label}
                    className={`bar ${sides[value > 0 ? 0 : 1]}`}
                    d={barPath(middle(i) - bar / 2, bar, panel.at(0), panel.at(value))}
                />
            ) : null;
        });

    const renderPairs = (panel) =>
        turns.map((turn, i) =>
            panel.values(turn).map((value, player) => {
                const bar = Math.min(maxBar, column * 0.38);
                const x = middle(i) + (player ? 1 : -1 - bar);
                return value ? (
                    <path
                        key={`${turn.label} ${player}`}
                        className={`bar ${sides[player]}`}
                        d={barPath(x, bar, panel.at(0), panel.at(value))}
                    />
                ) : null;
            })
        );

    const renderers = { lines: renderLines, advantage: renderAdvantage, pairs: renderPairs };
    // a label takes about 34px; the round's first turn always has one
    const labelEvery = Math.ceil(36 / column);
    const showsLabel = (turn, i) =>
        turn.turn <= 1
            ? turn.turn === 1 || turns[i + 1]?.turn !== 1
            : (turn.turn - 1) % labelEvery === 0;
    // no label right before the next round's
    const crowded = (i) =>
        turns
            .slice(i + 1, i + labelEvery)
            .some((turn, n) => showsLabel(turn, i + 1 + n) && turn.turn <= 1);

    const tip = hovered === null ? null : turns[hovered];
    const tipOnLeft = hovered !== null && middle(hovered) > width / 2;

    return (
        <div className='report-chart' ref={setElement}>
            <div
                className='report-chart-inner'
                style={{ width }}
                onMouseLeave={() => setHovered(null)}
            >
                {size && (
                    <svg
                        width={width}
                        height={height}
                        role='img'
                        aria-label='Charts of the game, turn by turn. The game narrative has the same figures.'
                    >
                        {panels.map((panel, n) => (
                            <g key={panel.id}>
                                <rect
                                    className={n % 2 ? 'panel alternate' : 'panel'}
                                    y={panel.boxTop}
                                    width={width}
                                    height={panel.bottom + panelPadding - panel.boxTop}
                                    rx='4'
                                />
                                {turns.map(
                                    (turn, i) =>
                                        (turn.round % 2 === 0 || turn.isSwing) && (
                                            <rect
                                                key={turn.label}
                                                className={turn.isSwing ? 'swing' : 'round'}
                                                x={left + column * i}
                                                y={panel.top}
                                                width={column}
                                                height={panel.height}
                                            />
                                        )
                                )}
                            </g>
                        ))}
                        {[selected, hovered].map(
                            (i, n) =>
                                i !== null && (
                                    <rect
                                        key={n}
                                        className={n ? 'hovered' : 'selected'}
                                        x={left + column * i}
                                        y={titleHeight}
                                        width={column}
                                        height={height - titleHeight - axisHeight}
                                    />
                                )
                        )}
                        {panels.map((panel) => (
                            <g key={panel.id}>
                                <text className='panel-title' x={left} y={panel.top - 9}>
                                    {panel.title}
                                </text>
                                {panel.ticks.map((tick) => (
                                    <g key={tick}>
                                        <line
                                            className={tick === 0 ? 'zero' : 'grid'}
                                            x1={left}
                                            x2={width - right}
                                            y1={panel.at(tick)}
                                            y2={panel.at(tick)}
                                        />
                                        <text className='tick' x={left - 6} y={panel.at(tick) + 4}>
                                            {/* an advantage is a number of dice for whichever side */}
                                            {Math.abs(tick)}
                                        </text>
                                    </g>
                                ))}
                                {renderers[panel.kind](panel)}
                            </g>
                        ))}
                        {runs.map((run) => {
                            const runWidth = column * (run.end - run.start + 1) - 2;
                            const x = left + column * run.start + 1;
                            return (
                                <g key={run.start} className={sides[run.leader] || 'even'}>
                                    <rect
                                        className='situation'
                                        x={x}
                                        y={stripTop}
                                        width={runWidth}
                                        height={stripHeight}
                                        rx='3'
                                    />
                                    {run.label.length * 6.6 + 8 < runWidth && (
                                        <text
                                            className='situation-label'
                                            x={x + runWidth / 2}
                                            y={stripTop + 16}
                                        >
                                            {run.label}
                                        </text>
                                    )}
                                </g>
                            );
                        })}
                        {turns.map(
                            (turn, i) =>
                                showsLabel(turn, i) &&
                                (turn.turn <= 1 || !crowded(i)) && (
                                    <text
                                        key={turn.label}
                                        className='turn-label'
                                        x={middle(i)}
                                        y={height - 6}
                                    >
                                        {turn.turn ? turn.label : `R${turn.round}`}
                                    </text>
                                )
                        )}
                        {turns.map((turn, i) => (
                            <rect
                                key={turn.label}
                                className='hit'
                                x={left + column * i}
                                y='0'
                                width={column}
                                height={height}
                                onMouseEnter={() => setHovered(i)}
                                onClick={() => onSelect(i)}
                            />
                        ))}
                    </svg>
                )}
                {tip && (
                    <div
                        className='report-tip'
                        style={
                            tipOnLeft
                                ? { right: width - middle(hovered) + column / 2 + 6 }
                                : { left: middle(hovered) + column / 2 + 6 }
                        }
                    >
                        <strong>{tip.label}</strong>
                        <table>
                            <thead>
                                <tr>
                                    <td></td>
                                    {players.map((player, i) => (
                                        <th key={player.name}>
                                            <span className={`swatch ${sides[i]}`} />
                                            {player.name}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {[
                                    ['Life', tip.life],
                                    ['Unspent dice', tip.dice],
                                    ['Battlefield value', tip.board]
                                ].map(([label, values]) => (
                                    <tr key={label}>
                                        <td>{label}</td>
                                        <td>{formatNumber(values[0])}</td>
                                        <td>{formatNumber(values[1])}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {tip.attacks.map((attack, i) => (
                            <div key={i}>
                                {players[attack.player].name} attacked with{' '}
                                {attack.units.join(', ')}
                            </div>
                        ))}
                        <div>
                            {tip.situation.leader !== null &&
                                `${players[tip.situation.leader].name}: `}
                            {tip.situation.label}
                            {tip.situation.compensated && ', with compensation'}
                        </div>
                        {tip.isSwing && (
                            <div>Advantage swing: {formatNumber(Math.abs(tip.swing))}</div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export { formatNumber, formatSigned };
export default GameReportChart;
