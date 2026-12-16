import React, { useEffect } from 'react';
import { shallowEqual, useDispatch, useSelector } from 'react-redux';
import AlertPanel from '../Components/Site/AlertPanel';
import { useNavigate } from 'react-router-dom';

import { logout } from '../redux/actions';

const Logout = () => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const { apiMessage, apiSuccess, loggedOut } = useSelector(
        (state) => ({
            apiMessage: state.api.LOGOUT_ACCOUNT ? state.api.LOGOUT_ACCOUNT.message : undefined,
            apiSuccess: state.api.LOGOUT_ACCOUNT ? state.api.LOGOUT_ACCOUNT.success : undefined,
            loggedOut: state.account.loggedOut
        }),
        shallowEqual
    );

    useEffect(() => {
        dispatch(logout());
    }, [dispatch]);

    useEffect(() => {
        if (loggedOut) {
            navigate('/');
        }
    }, [loggedOut, navigate]);

    const errorBar = apiSuccess === false ? <AlertPanel type='error' message={apiMessage} /> : null;

    return (
        <div className='col-sm-6 offset-sm-3'>
            {errorBar}
            Logging you out of your account, please wait...
        </div>
    );
};

Logout.displayName = 'Logout';

export default Logout;
