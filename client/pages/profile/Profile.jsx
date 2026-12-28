import React from 'react';
import { Col, Alert } from 'react-bootstrap';
import { useSelector, useStore } from 'react-redux';
import { toast } from 'react-toastify';

import Profile from '../../Components/Profile/Profile';
import { saveProfile } from '../../redux/actions';

const ProfileContainer = () => {
    const store = useStore();
    const user = useSelector((state) => state.account.user);
    const isLoading = useSelector((state) => state.api.SAVE_PROFILE?.loading);

    if (!user) {
        return <Alert variant='danger'>You need to be logged in to view your profile</Alert>;
    }

    const handleSubmit = async (profile) => {
        const response = await store.dispatch(saveProfile(user.username, profile));
        if (response) {
            toast.success(
                'Profile saved. Settings changed here may only apply at the start of your next game.'
            );
        } else {
            toast.error(
                store.getState().api.SAVE_PROFILE?.message || 'Your profile could not be saved.'
            );
        }
    };

    return (
        <Col lg={{ span: 10, offset: 1 }}>
            <div className='lobby-card'>
                <Profile onSubmit={handleSubmit} isLoading={isLoading} />
            </div>
        </Col>
    );
};

export default ProfileContainer;
