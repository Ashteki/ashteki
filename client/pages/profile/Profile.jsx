import React from 'react';
import { Col, Alert } from 'react-bootstrap';
import { useSelector, useDispatch } from 'react-redux';

import Profile from '../../Components/Profile/Profile';
import { saveProfile, clearApiStatus } from '../../redux/actions';
import ApiStatus from '../../Components/Site/ApiStatus';

const ProfileContainer = () => {
    const dispatch = useDispatch();
    const user = useSelector((state) => state.account.user);
    const apiState = useSelector((state) => {
        const retState = state.api['SAVE_PROFILE'];

        if (retState?.success) {
            retState.message =
                'Profile saved successfully.  Please note settings changed here may only apply at the start of your next game.';

            setTimeout(() => {
                dispatch(clearApiStatus('SAVE_PROFILE'));
            }, 5000);
        }

        return retState;
    });

    if (!user) {
        return <Alert variant='danger'>You need to be logged in to view your profile</Alert>;
    }

    return (
        <Col lg={{ span: 10, offset: 1 }}>
            <ApiStatus state={apiState} onClose={() => dispatch(clearApiStatus('SAVE_PROFILE'))} />
            <div className='lobby-card'>
                <Profile
                    onSubmit={(profile) => {
                        return dispatch(saveProfile(user.username, profile));
                    }}
                    isLoading={apiState?.loading}
                />
            </div>
        </Col>
    );
};

export default ProfileContainer;
