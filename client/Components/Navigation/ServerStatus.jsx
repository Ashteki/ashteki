import React from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheckCircle, faTimesCircle, faBan } from '@fortawesome/free-solid-svg-icons';

import './ServerStatus.scss';
import { useSelector } from 'react-redux';

/**
 * The connection to a server: a tick coloured by the ping time, after "<serverType>: <ping>".
 * With compact, that text is hidden (but still measurable, see PlayerStats) and the tick's
 * tooltip gives the ping instead.
 */
const ServerStatus = (props) => {
    const { compact, connecting, connected, responseTime, serverType } = props;
    const currentGame = useSelector((state) => state.lobby.currentGame);
    const isReplay = currentGame?.isReplay;

    let className = '';
    let toolTip = `${serverType} is`;
    let pingText;
    let icon = faCheckCircle;
    let splash = null;

    if (connected) {
        className += ' text-success';
        toolTip += ' connected';

        let pingClass;

        if (responseTime === undefined) {
            pingText = <span>Waiting for ping</span>;
        } else {
            if (responseTime < 150) {
                pingClass = 'text-success';
            } else if (responseTime < 300) {
                pingClass = 'text-warning';
            } else {
                pingClass = 'text-danger';
            }

            className = pingClass;
            toolTip += ` (${responseTime}ms)`;

            pingText = (
                <React.Fragment>
                    <span>{serverType}: </span>
                    <span className={pingClass}>{responseTime}ms</span>
                </React.Fragment>
            );
        }
    } else if (connecting) {
        className += ' text-warning';
        icon = faTimesCircle;
        toolTip += ' connecting';
        pingText = (
            <React.Fragment>
                <span>{serverType}: </span>
                <span className='text-warning'>Connecting</span>
            </React.Fragment>
        );
    } else {
        className += ' text-danger';
        icon = faBan;
        toolTip += ' disconnected';
        pingText = (
            <React.Fragment>
                <span>{serverType}: </span>
                <span className='text-danger'>Disconnected</span>
            </React.Fragment>
        );
        splash = !isReplay && (
            <div className='disconnect-splash panel'>
                <span className='text-danger'>Disconnected!</span>
            </div>
        );
    }

    return (
        <li className='server-status'>
            <span className={classNames('ping-text', { collapsed: compact })}>{pingText}</span>
            <span className={className}>
                <FontAwesomeIcon icon={icon} title={toolTip} />
            </span>
            {splash}
        </li>
    );
};

ServerStatus.displayName = 'ServerStatus';
ServerStatus.propTypes = {
    compact: PropTypes.bool,
    connected: PropTypes.bool,
    connecting: PropTypes.bool,
    responseTime: PropTypes.number,
    serverType: PropTypes.string
};

export default ServerStatus;
