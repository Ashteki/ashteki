import React from 'react';
import { Navbar, Nav, NavDropdown, NavbarBrand } from 'react-bootstrap';
import { shallowEqual, useSelector } from 'react-redux';
import classNames from 'classnames';

import Link from './Link';
import { RightMenu, ProfileMenu, LeftMenu } from '../../menus';
import ProfileDropdown from './ProfileDropdown';
import ServerStatus from './ServerStatus';

import './Navigation.scss';
import GameCountMenu from './GameCountMenu';
import LobbyUserCount from './LobbyUserCount';

/**
 * @typedef { import('../../menus').MenuItem } MenuItem
 */

/**
 * @typedef NavigationProps
 * @property {string} appName The name of the application, displayed on the left hand side of the navbar
 * @property {User} user The currently logged in user
 */

/**
 * @param {NavigationProps} props
 */
const Navigation = (props) => {
    const { currentGame, lobbyResponse, lobbySocketConnected, lobbySocketConnecting } = useSelector(
        (state) => ({
            games: state.lobby.games,
            currentGame: state.lobby.currentGame,
            lobbyResponse: state.lobby.responseTime,
            lobbySocketConnected: state.lobby.connected,
            lobbySocketConnecting: state.lobby.connecting
        }),
        shallowEqual
    );
    const { gameConnected, gameConnecting, gameResponse } = useSelector(
        (state) => ({
            gameConnected: state.games.connected,
            gameConnecting: state.games.connecting,
            gameResponse: state.games.responseTime
        }),
        shallowEqual
    );

    /**
     * @param {MenuItem} menuItem The menu item
     * @param {User} user The logged in user
     * @returns {boolean} Whether or not the user can see this menu item
     */
    const userCanSeeMenu = (menuItem, user) => {
        // no permission required
        if (!menuItem.permission) {
            return true;
        }
        if (!user?.permissions) {
            return false;
        }

        return !!user.permissions[menuItem.permission];
    };

    /**
     * Filter a list of menu items to what the logged in user can see
     * @param {MenuItem[]} menuItems The list of menu items
     * @param {User} user The logged in user
     * @returns {MenuItem[]} The filtered menu items
     */
    const filterMenuItems = (menuItems, user) => {
        const returnedItems = [];

        for (const menuItem of menuItems) {
            if (user && menuItem.showOnlyWhenLoggedOut) {
                continue;
            }

            if (!user && menuItem.showOnlyWhenLoggedIn) {
                continue;
            }

            if (!userCanSeeMenu(menuItem, user)) {
                continue;
            }

            returnedItems.push(menuItem);
        }

        return returnedItems;
    };

    /**
     * Render a list of menu items to react components
     * @param {MenuItem[]} menuItems The menu items
     * @param {boolean} inBar Whether these are for the bar itself, not the collapsing menu
     * @returns {JSX.Element[]} The list of rendered menu items
     */
    const renderMenuItems = (menuItems, inBar = false) => {
        return filterMenuItems(menuItems, props.user).map((menuItem) => {
            const children =
                menuItem.childItems && filterMenuItems(menuItem.childItems, props.user);
            if (children && children.length > 0) {
                return (
                    <NavDropdown
                        key={menuItem.title}
                        title={menuItem.title}
                        id={`nav-${menuItem.title}`}
                    >
                        {children.map((menuItem) => {
                            if (!menuItem.path) {
                                return <></>;
                            }

                            return (
                                <NavDropdown.Item
                                    key={menuItem.title || menuItem.path}
                                    as={Link}
                                    href={menuItem.path}
                                    className='navbar-item interactable dropdown-child'
                                >
                                    {menuItem.title}
                                </NavDropdown.Item>
                            );
                        })}
                    </NavDropdown>
                );
            }

            if (!menuItem.path) {
                return <></>;
            }

            const isCurrent = [menuItem.path, ...(menuItem.subPaths || [])].includes(
                window.location.pathname
            );

            return (
                <Nav.Link
                    key={menuItem.path || menuItem.title}
                    href={menuItem.path}
                    as={Link}
                    className={classNames({
                        active: isCurrent,
                        // Narrow screens have these in the bar instead (see bar-links)
                        'd-none d-lg-block': menuItem.alwaysInBar && !inBar
                    })}
                >
                    {menuItem.title}
                </Nav.Link>
            );
        });
    };

    return (
        <Navbar variant='dark' className='navbar-sm' fixed='top' expand='lg' collapseOnSelect>
            <NavbarBrand href='/'>Ashteki</NavbarBrand>
            <Nav className='bar-links flex-row me-auto d-lg-none'>
                {renderMenuItems(
                    LeftMenu.filter((item) => item.alwaysInBar),
                    true
                )}
            </Nav>
            <Navbar.Toggle aria-controls='navbar' />
            <Navbar.Collapse id='navbar'>
                <Nav>{renderMenuItems(LeftMenu)}</Nav>
                <Nav className='ms-auto'>
                    <GameCountMenu />
                    <LobbyUserCount />
                    {!currentGame && (
                        <ServerStatus
                            connected={lobbySocketConnected}
                            connecting={lobbySocketConnecting}
                            serverType='Lobby'
                            responseTime={lobbyResponse}
                        />
                    )}
                    {currentGame?.started && (
                        <ServerStatus
                            connected={gameConnected}
                            connecting={gameConnecting}
                            serverType='Game server'
                            responseTime={gameResponse}
                        />
                    )}
                    {renderMenuItems(RightMenu)}
                    <ProfileDropdown menu={ProfileMenu} user={props.user} />

                    <Nav.Link
                        target='_blank'
                        rel='noopener noreferrer'
                        href='https://www.patreon.com/ashteki'
                    >
                        <span className='patreon-link'>Patreon</span>
                    </Nav.Link>
                </Nav>
            </Navbar.Collapse>
        </Navbar>
    );
};

export default Navigation;
