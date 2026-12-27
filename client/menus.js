/**
 * @typedef MenuItem
 * @property {string} [path] The url path
 * @property {string[]} [subPaths] Other paths that show this item as the current one
 * @property {string} title The title to show to the user
 * @property {boolean} [showOnlyWhenLoggedIn] Whether or not this menu item only shows for logged in users
 * @property {boolean} [showOnlyWhenLoggedOut] Whether or not this menu item only shows for logged out users
 * @property {Permission} [permission] The permission required to see this menu item
 * @property {boolean} [alwaysInBar] Whether narrow screens show this item in the navbar itself rather than in the collapsed menu
 * @property {MenuItem[]} [childItems] Child menu items
 */

/**
 * @type {MenuItem[]} The list of menu items for the left side menu
 */
export const LeftMenu = [
    { path: '/', title: 'Play', alwaysInBar: true },
    { path: '/cards', title: 'Cards', showOnlyWhenLoggedIn: false, alwaysInBar: true },
    {
        path: '/decks',
        subPaths: ['/decks/published', '/decks/precons'],
        title: 'Decks',
        showOnlyWhenLoggedIn: true,
        alwaysInBar: true
    },
    // My Decks needs a login, so without one the decks page opens on the published decks
    {
        path: '/decks/published',
        subPaths: ['/decks', '/decks/precons'],
        title: 'Decks',
        showOnlyWhenLoggedOut: true,
        alwaysInBar: true
    },
    {
        path: '/decks/chimera',
        title: 'Chimera',
        showOnlyWhenLoggedIn: true,
        permission: 'isSupporter'
    },
    { path: '/events', subPaths: ['/leagues/phx', '/leagues/ffl'], title: 'Events' },
    { path: '/results', title: 'Results', showOnlyWhenLoggedIn: true },
    { path: '/faq', title: 'Help' },
    {
        title: 'Admin',
        showOnlyWhenLoggedIn: true,
        childItems: [
            { path: '/users', title: 'Users', permission: 'canManageUsers' },
            { path: '/useralts', title: 'User Alts', permission: 'canManageTournaments' },
            { path: '/nodes', title: 'Nodes', permission: 'canManageNodes' },
            { path: '/banlist', title: 'Ban List', permission: 'canManageBanlist' },
            { path: '/taggedgames', title: 'Tagged Games', permission: 'canManageTournaments' },
            { path: '/cardstats', title: 'Card Stats', permission: 'isAdmin' }
        ]
    }
];

/**
 * @type {MenuItem[]} The list of menu items for the right side menu
 */
export const RightMenu = [
    { path: '/login', title: 'Login', showOnlyWhenLoggedOut: true },
    { path: '/register', title: 'Register', showOnlyWhenLoggedOut: true, position: 'right' }
];

/**
 * @type {MenuItem[]} The menu items that appear in the profile menu
 */
export const ProfileMenu = [
    { title: 'Profile', path: '/profile' },
    // { title: 'Security', path: '/security' },
    // { title: 'Block List', path: '/blocklist' },
    { title: 'Logout', path: '/logout' }
];
