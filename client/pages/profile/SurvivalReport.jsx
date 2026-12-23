import React, { useEffect, useCallback } from 'react';
import { useSelector, useDispatch } from 'react-redux';

import AlertPanel from '../../Components/Site/AlertPanel';
import * as actions from '../../redux/actions';
import dayjs from 'dayjs';

function SurvivalReport() {
    const survivalStats = useSelector((state) => state.stats && state.stats.survivalStats);
    const apiLoading = useSelector((state) =>
        state.api.REQUEST_SURVIVALSTATS ? state.api.REQUEST_SURVIVALSTATS.loading : undefined
    );
    const apiMessage = useSelector((state) =>
        state.api.REQUEST_SURVIVALSTATS ? state.api.REQUEST_SURVIVALSTATS.message : undefined
    );
    const apiSuccess = useSelector((state) =>
        state.api.REQUEST_SURVIVALSTATS ? state.api.REQUEST_SURVIVALSTATS.success : undefined
    );
    const dispatch = useDispatch();

    const loadSurvivalStats = useCallback(() => {
        dispatch(actions.loadSurvivalStats());
    }, [dispatch]);

    useEffect(() => {
        loadSurvivalStats();
    }, [loadSurvivalStats]);

    const gameRecord = (score) => {
        return (
            <tr>
                <td className='inset nowrap-sm'>{score.phoenixborn}</td>
                <td className='nowrap-sm'>{score.deckName}</td>
                <td className='nowrap-sm'>{score.score}</td>
                <td className='nowrap-sm'>{dayjs(score.date).format('DD-MMM-YYYY')}</td>
            </tr>
        );
    };

    const AspectSection = (key, stat) => {
        return (
            <>
                <tr key={'stat-' + key}>
                    <td className='nowrap-sm' colSpan='4'>
                        {stat.deckName}
                    </td>
                </tr>
                {stat.scores
                    .sort((a, b) => b.score - a.score)
                    .slice(0, 3)
                    .map((s) => gameRecord(s))}
            </>
        );
    };

    if (apiLoading) {
        return <div>Loading games from the server...</div>;
    } else if (!apiSuccess) {
        return <AlertPanel type='error' message={apiMessage} />;
    }

    let statisticRows = [];
    if (survivalStats) {
        statisticRows = Object.entries(survivalStats)
            .sort((a, b) => b - a)
            .map(([key, stat]) => {
                return AspectSection(key, stat);
            });
    }

    let table =
        statisticRows.length === 0 ? (
            <div>You have no recorded survival games - yet!</div>
        ) : (
            <div className='table-responsive'>
                <table className='table table-striped table-dark'>
                    <thead>
                        <tr>
                            <th className='inset'>Phoenixborn</th>
                            <th>Deck</th>

                            <th>Score</th>

                            <th>Date</th>
                        </tr>
                    </thead>
                    <tbody>{statisticRows}</tbody>
                </table>
            </div>
        );

    return <div className='profile full-height'>{table}</div>;
}

SurvivalReport.displayName = 'SurvivalReport';

export default SurvivalReport;
