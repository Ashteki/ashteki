import React, { useEffect, useState } from 'react';
import Panel from '../Site/Panel';
import './ReplayControls.scss';
import { Form } from 'react-bootstrap';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faBackward,
    faBackwardFast,
    faBackwardStep,
    faForward,
    faForwardFast,
    faForwardStep,
    faPause,
    faPlay
} from '@fortawesome/free-solid-svg-icons';
import { shallowEqual, useDispatch, useSelector } from 'react-redux';
import {
    replayRoundBack,
    replayRoundForward,
    replayStepBack,
    replayStepForward,
    replayTurnBack,
    replayTurnForward
} from '../../redux/actions';

// seconds between steps in autoplay; the slider runs from slowest (left) to fastest (right)
const MIN_STEP_SECONDS = 1;
const MAX_STEP_SECONDS = 2;

const ReplayControls = () => {
    const dispatch = useDispatch();
    const [isPlaying, setIsPlaying] = useState(false);
    const [stepTime, setStepTime] = useState(1500);

    const togglePlay = () => {
        setIsPlaying(!isPlaying);
    };

    const doForwardStep = () => {
        dispatch(replayStepForward());
    };
    const doForwardTurnStep = () => {
        dispatch(replayTurnForward());
    };
    const doForwardRoundStep = () => {
        dispatch(replayRoundForward());
    };
    const doBackStep = () => {
        dispatch(replayStepBack());
    };
    const doBackTurnStep = () => {
        dispatch(replayTurnBack());
    };
    const doBackRoundStep = () => {
        dispatch(replayRoundBack());
    };

    useEffect(() => {
        if (!isPlaying) {
            return;
        }
        //Implementing the setInterval method
        const interval = setInterval(() => {
            doForwardStep();
        }, stepTime);

        //Clearing the interval
        return () => clearInterval(interval);
    }, [isPlaying, doForwardStep, stepTime]);

    const tagToTitle = {
        prepare: 'Start of Round',
        ability: 'Player Action',
        'begin-turn': 'Start of Turn',
        'attackers-declared': 'Attackers Declared',
        'defenders-declared': 'Defenders Declared',
        'battle-resolved': 'Battle Resolved',
        update: 'Update',
        end: 'Game End'
    };
    const { stepIndex, stepTag, atEnd, round, turn } = useSelector(
        (state) => ({
            stepIndex: state.lobby.stepIndex,
            stepTag: state.lobby.stepTag,
            atEnd: state.lobby.stepIndex === state.lobby.replayData?.length - 1,
            round: state.lobby.currentGame.round,
            turn: state.lobby.currentGame.activePlayerTurn
        }),
        shallowEqual
    );

    // autoplay stops at the last step
    useEffect(() => {
        if (atEnd) {
            setIsPlaying(false);
        }
    }, [atEnd, isPlaying]);

    const title = tagToTitle[stepTag] || stepTag;

    return (
        <Panel title='REPLAY' cardClass='border-purple'>
            <div className='replay-step-title'>
                Round {round} {turn && ', Turn' + turn}
            </div>
            <div className='replay-step-title'>{title}</div>
            <div className='replay-controls'>
                <button
                    onClick={() => doBackStep()}
                    title='Step backward'
                    className='replay-control  btn-primary'
                >
                    <FontAwesomeIcon icon={faBackwardStep} />
                </button>
                <div className='replay-index'>{stepIndex}</div>
                <button
                    onClick={() => doForwardStep()}
                    title='Step forward'
                    className='replay-control  btn-primary'
                >
                    <FontAwesomeIcon icon={faForwardStep} />
                </button>
                <button
                    onClick={() => togglePlay()}
                    title='Play / Pause'
                    className='replay-control  btn-primary'
                >
                    <FontAwesomeIcon icon={isPlaying ? faPause : faPlay} />
                </button>
            </div>
            <div className='replay-controls'>
                <button
                    onClick={() => doBackRoundStep()}
                    title='Round backward'
                    className='replay-control  btn-primary'
                >
                    <FontAwesomeIcon icon={faBackwardFast} />
                </button>
                <button
                    onClick={() => doBackTurnStep()}
                    title='Turn backward'
                    className='replay-control  btn-primary'
                >
                    <FontAwesomeIcon icon={faBackward} />
                </button>
                <button
                    onClick={() => doForwardTurnStep()}
                    title='Turn forward'
                    className='replay-control  btn-primary'
                >
                    <FontAwesomeIcon icon={faForward} />
                </button>
                <button
                    onClick={() => doForwardRoundStep()}
                    className='replay-control  btn-primary'
                    title='Round forward'
                >
                    <FontAwesomeIcon icon={faForwardFast} />
                </button>
            </div>
            <div className='replay-controls'>
                Speed:
                <Form.Range
                    aria-label='Replay speed'
                    aria-valuetext={`${stepTime / 1000} seconds a step`}
                    min={MIN_STEP_SECONDS}
                    max={MAX_STEP_SECONDS}
                    step='0.25'
                    value={MIN_STEP_SECONDS + MAX_STEP_SECONDS - stepTime / 1000}
                    onChange={(event) =>
                        setStepTime(
                            (MIN_STEP_SECONDS + MAX_STEP_SECONDS - event.target.value) * 1000
                        )
                    }
                />
                <span className='replay-speed' title='Seconds between steps'>
                    {(stepTime / 1000).toFixed(2)}s
                </span>
            </div>
        </Panel>
    );
};

export default ReplayControls;
