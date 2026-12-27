import React, { useState, useRef } from 'react';
import { Form, Button, Alert, Col, Row, Spinner } from 'react-bootstrap';
import { Formik } from 'formik';
import { useSelector } from 'react-redux';
import { Tab, TabList, TabPanel, Tabs } from 'react-tabs';
import * as yup from 'yup';
import 'react-tabs/style/react-tabs.css';
import Panel from '../Site/Panel';

import ProfileMain, { EloContext } from './ProfileMain';
import ProfileBackground from './ProfileBackground';
import InGameSettings from './InGameSettings';
import LayoutSettings from './LayoutSettings';
import ProfileCardSize from './ProfileCardSize';
import BlankBg from '../../assets/img/bgs/blank.png';
const AshesRebornBg = new URL('../../assets/img/bgs/lobby_screen_ascendancy.jpg', import.meta.url)
    .href;
import { toBase64 } from '../../util.js';

import './Profile.scss';

/**
 * User profile settings
 * @typedef {Object} SettingsDetails
 * @property {string} background The game board background
 * @property {string} cardSize The size of the cards to display
 */

/**
 * User profile
 * @typedef {Object} ProfileDetails
 * @property {string} username The user new username
 * @property {string} email The user email address
 * @property {SettingsDetails} settings The user profile settings
 */

/**
 * The user's in game options
 * @typedef {Object} GameOptionsDetails
 * @property {boolean} orderForcedAbilities Whether or not to order forced abilities
 * @property {boolean} confirmOneClick Force a prompt for one click abilities
 */

/**
 * Existing Profile Details
 * @typedef {Object} ExistingProfileDetails
 * @property {string} username
 * @property {string} email The user email address
 * @property {SettingsDetails} settings The user profile settings
 * @property {GameOptionsDetails} gameOptions The user email address
 * @property {File} avatar The avatar
 */

/**
 * @typedef {Object} ProfileProps
 * @property {function(ProfileDetails): void} onSubmit The onSubmit callback
 * @property {User} user The user object
 * @property {boolean} isLoading Wheter or not the profile is loading from the server
 */

/**
 * @type {ExistingProfileDetails}
 */
const initialValues = {
    avatar: undefined,
    email: '',
    username: '',
    settings: {
        background: '',
        cardSize: '',
        eloOptOut: false
    },
    gameOptions: {
        confirmOneClick: false,
        allowAutoCancel: false,
        orderForcedAbilities: false,
        bluffTimer: 0,
        alertTimer: 5,
        alwaysGroupTactics: false,
        dontIceTrapOwnUnits: true,
        allowEthersightOwnDice: false,
        noAttackAlerts: false,
        noCardZoom: false,
        noStickyZoom: false,
        leftMode: true,
        fullLayout: false,
        manualAlts: false
    }
};

// The tab with the fields that are validated (see the schema below)
const ACCOUNT_TAB = 0;

/**
 * @param {ProfileProps} props
 */
const Profile = ({ onSubmit, isLoading }) => {
    // USE AUTH for PROFILE and SAVED user state, use ACCOUNT for temporary changes
    const user = useSelector((state) => state.auth.user);
    const [localBackground, setBackground] = useState(user?.settings.background);
    const [localCardSize, setCardSize] = useState(user?.settings.cardSize);
    const [customBg, setCustomBg] = useState(null);
    const [tabIndex, setTabIndex] = useState(ACCOUNT_TAB);
    const topRef = useRef(null);
    const [bluffTimer, setBluffTimer] = useState(user?.settings.optionSettings.bluffTimer || 0);
    let defaultAlertTimer = 5;
    if (user?.settings.optionSettings.alertTimer !== null) {
        defaultAlertTimer = user?.settings.optionSettings.alertTimer;
    }
    const [alertTimer, setAlertTimer] = useState(defaultAlertTimer);
    const [eloOptOut, setEloOptOut] = useState(user?.settings?.eloOptOut);

    const backgrounds = [{ name: 'none', label: 'none', imageUrl: BlankBg }];

    backgrounds.push({
        name: 'ashesreborn',
        label: 'Ashes Ascendancy',
        imageUrl: AshesRebornBg
    });

    if (!user) {
        return <Alert variant='danger'>You need to be logged in to view your profile.</Alert>;
    }

    initialValues.email = user.email;
    initialValues.username = user.username;
    if (user?.settings?.optionSettings) {
        // The server has no defaults for these three, and Formik can't change a switch whose value
        // is undefined
        initialValues.gameOptions = {
            noAttackAlerts: false,
            dontIceTrapOwnUnits: false,
            allowEthersightOwnDice: false,
            ...user.settings.optionSettings
        };
    }

    const handleEloChange = (event) => {
        setEloOptOut(event.target.checked);
    };

    const schema = yup.object({
        avatar: yup
            .mixed()
            .test(
                'fileSize',
                'Image must be less than 100KB in size',
                (value) => !value || value.size <= 100 * 1024
            )
            .test(
                'fileType',
                'Unsupported image format',
                (value) =>
                    !value ||
                    ['image/jpg', 'image/jpeg', 'image/gif', 'image/png'].includes(value.type)
            ),
        username: yup
            .string()
            .required('You must specify a username')
            .min(3, 'Your username must be at least 3 characters long')
            .max(15, 'Your username cannot be more than 15 charcters')
            .matches(
                /^[A-Za-z0-9_-]+$/,
                'Usernames must only use the characters a-z, 0-9, _ and -'
            ),
        email: yup
            .string()
            .email('Please enter a valid email address')
            .required('You must specify an email address'),
        password: yup.string().min(6, 'Password must be at least 6 characters'),
        passwordAgain: yup
            .string()
            .oneOf([yup.ref('password'), null], 'The passwords you have entered do not match')
    });

    return (
        <Formik
            validationSchema={schema}
            onSubmit={async (values) => {
                /**
                 * @type {ProfileDetails}
                 */
                const submitValues = {
                    avatar: values.avatar ? await toBase64(values.avatar) : null,
                    email: values.email,
                    username: values.username,
                    password: values.password,
                    settings: { optionSettings: values.gameOptions }
                };

                if (localBackground) {
                    submitValues.settings.background = localBackground;
                }

                if (localCardSize) {
                    submitValues.settings.cardSize = localCardSize;
                }

                if (customBg) {
                    submitValues.customBackground = customBg;
                }

                if (bluffTimer) {
                    submitValues.settings.optionSettings.bluffTimer = bluffTimer;
                }

                if (alertTimer) {
                    submitValues.settings.optionSettings.alertTimer = alertTimer;
                }

                submitValues.settings.eloOptOut = eloOptOut;

                onSubmit(submitValues);

                topRef?.current?.scrollIntoView(false);
            }}
            initialValues={initialValues}
        >
            {(formProps) => (
                <Form
                    className='profile-form'
                    onSubmit={async (event) => {
                        event.preventDefault();
                        formProps.handleSubmit(event);

                        // the errors may be on a tab that isn't showing
                        const errors = await formProps.validateForm();
                        if (Object.keys(errors).length > 0) {
                            setTabIndex(ACCOUNT_TAB);
                        }
                    }}
                >
                    <div ref={topRef} />
                    {/* every tab stays rendered, so unsaved changes survive switching tabs */}
                    <Tabs
                        selectedIndex={tabIndex}
                        onSelect={(index) => setTabIndex(index)}
                        forceRenderTabPanel
                    >
                        <TabList>
                            <Tab>Account</Tab>
                            <Tab>Appearance</Tab>
                            <Tab>Behaviour</Tab>
                        </TabList>
                        <TabPanel>
                            <EloContext.Provider value={eloOptOut}>
                                <ProfileMain
                                    formProps={formProps}
                                    user={user}
                                    handleEloChange={handleEloChange}
                                />
                            </EloContext.Provider>
                        </TabPanel>
                        <TabPanel>
                            <ProfileBackground
                                backgrounds={backgrounds}
                                selectedBackground={localBackground || user.settings.background}
                                customBackground={user.settings.customBackground}
                                onBackgroundSelected={async (name, file) => {
                                    if (name === 'custom') {
                                        let base64File = await toBase64(file);

                                        setCustomBg(base64File);
                                    }

                                    setBackground(name);
                                }}
                            />
                            <Row>
                                <Col sm='6'>
                                    <ProfileCardSize
                                        selectedCardSize={localCardSize || user.settings.cardSize}
                                        onCardSizeSelected={(name) => setCardSize(name)}
                                    />
                                </Col>
                                <Col sm='6'>
                                    <LayoutSettings formProps={formProps} />
                                </Col>
                            </Row>
                        </TabPanel>
                        <TabPanel>
                            <Row>
                                <Col sm='6'>
                                    <InGameSettings formProps={formProps} />
                                </Col>
                                <Col sm='6'>
                                    <Panel title='Bluff timer'>
                                        <Form.Range
                                            min='0'
                                            max='10'
                                            tooltip='on'
                                            value={bluffTimer}
                                            onChange={(event) => setBluffTimer(event.target.value)}
                                        />
                                        <br />
                                        {bluffTimer} seconds
                                    </Panel>
                                    <Panel title='Alert timer'>
                                        <Form.Range
                                            min='0'
                                            max='10'
                                            tooltip='on'
                                            value={alertTimer}
                                            onChange={(event) => setAlertTimer(event.target.value)}
                                        />
                                        <br />
                                        {alertTimer} seconds
                                    </Panel>
                                </Col>
                            </Row>
                        </TabPanel>
                    </Tabs>
                    <div className='text-center profile-submit'>
                        <Button variant='primary' type='submit' disabled={isLoading}>
                            {isLoading ? (
                                <Spinner
                                    animation='border'
                                    size='sm'
                                    as={'span'}
                                    role='status'
                                    aria-hidden='true'
                                />
                            ) : null}
                            Save
                        </Button>
                    </div>
                </Form>
            )}
        </Formik>
    );
};

export default Profile;
