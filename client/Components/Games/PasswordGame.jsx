import React from 'react';
import { shallowEqual, useSelector, useDispatch } from 'react-redux';

import AlertPanel from '../Site/AlertPanel';
import Panel from '../Site/Panel';

import { useState } from 'react';
import { Button } from 'react-bootstrap';
import { cancelPasswordJoin, sendSocketMessage } from '../../redux/actions';

const PasswordGame = () => {
    const { passwordError, passwordJoinType, passwordGame } = useSelector(
        (state) => ({
            passwordError: state.lobby.passwordError,
            passwordGame: state.lobby.passwordGame,
            passwordJoinType: state.lobby.passwordJoinType
        }),
        shallowEqual
    );
    const [password, setPassword] = useState('');
    const dispatch = useDispatch();

    if (!passwordGame) {
        return null;
    }

    return (
        <div>
            <Panel title={passwordGame.name}>
                {passwordError && <AlertPanel type='danger' message={passwordError} />}
                <h3>Enter the password</h3>
                <div className='mt-1 mb-3'>
                    <input
                        className='form-control'
                        type='text'
                        onChange={(event) => setPassword(event.target.value)}
                        value={password}
                    />
                </div>
                <div className='text-center'>
                    <Button
                        variant='primary'
                        onClick={() => {
                            dispatch(
                                sendSocketMessage(
                                    passwordJoinType === 'Join' ? 'joingame' : 'watchgame',
                                    passwordGame.id,
                                    password
                                )
                            );
                        }}
                    >
                        {passwordJoinType}
                    </Button>
                    <Button variant='danger' onClick={() => dispatch(cancelPasswordJoin())}>
                        Cancel
                    </Button>
                </div>
            </Panel>
        </div>
    );
};

PasswordGame.displayName = 'PasswordGame';

export default PasswordGame;
