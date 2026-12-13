import React, { useEffect, useState, useCallback } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';

import AlertPanel from '../Components/Site/AlertPanel.jsx';
import Panel from '../Components/Site/Panel.jsx';
import Form from '../Components/Form/Form.jsx';

import * as actions from '../redux/actions';

function Register() {
    const dispatch = useDispatch();
    const navigate = useNavigate();

    const accountRegistered = useSelector((s) => s.account.registered);
    const apiLoading = useSelector((s) =>
        s.api.REGISTER_ACCOUNT ? s.api.REGISTER_ACCOUNT.loading : undefined
    );
    const apiMessage = useSelector((s) =>
        s.api.REGISTER_ACCOUNT ? s.api.REGISTER_ACCOUNT.message : undefined
    );
    const apiSuccess = useSelector((s) =>
        s.api.REGISTER_ACCOUNT ? s.api.REGISTER_ACCOUNT.success : undefined
    );

    const [successMessage, setSuccessMessage] = useState('');

    useEffect(() => {
        let tId;
        if (accountRegistered) {
            setSuccessMessage(
                'Your account was successfully registered.  You can now proceed to login.'
            );
            tId = setTimeout(() => navigate('/login'), 2000);
        }

        return () => clearTimeout(tId);
    }, [accountRegistered, navigate]);

    const onRegister = useCallback(
        (state) => {
            dispatch(
                actions.registerAccount({
                    username: state.username,
                    password: state.password,
                    email: state.email
                })
            );
        },
        [dispatch]
    );

    const errorBar = apiSuccess === false ? <AlertPanel type='error' message={apiMessage} /> : null;
    const successBar = successMessage ? (
        <AlertPanel type='success' message={successMessage} />
    ) : null;

    return (
        <div className='col-md-8 col-md-offset-2'>
            {errorBar}
            {successBar}
            <Panel title='Register an account'>
                <Form
                    name='register'
                    apiLoading={apiLoading}
                    buttonText='Register'
                    onSubmit={onRegister}
                />
            </Panel>
        </div>
    );
}

Register.displayName = 'Register';

export default Register;
