import React, { useState, useEffect } from 'react';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import './TimeLimitClock.scss';
dayjs.extend(utc);

function TimeLimitClock({ timeLimit, timeLimitStarted, timeLimitStartedAt }) {
    const [timeLeft, setTimeLeft] = useState(undefined);

    useEffect(() => {
        if (!timeLimitStarted) {
            return;
        }

        const timer = setInterval(() => {
            let endTime = dayjs(timeLimitStartedAt).add(timeLimit, 'minutes');
            const timeNow = dayjs();
            const secondsLeft = endTime.diff(timeNow);
            const d = dayjs.utc(secondsLeft);
            const mins = Math.trunc(secondsLeft / 1000 / 60);
            let time = mins + d.format(':ss');
            setTimeLeft(time);
        }, 1000);

        return () => clearInterval(timer);
    }, [timeLimitStarted, timeLimitStartedAt, timeLimit]);

    return <span className='clock'>{timeLeft}</span>;
}

TimeLimitClock.displayName = 'TimeLimitClock';

export default TimeLimitClock;
