import { Account } from '../types';

export default function (state = {}, action) {
    switch (action.type) {
        case 'REGISTER_ACCOUNT':
            return Object.assign({}, state, {
                registered: false
            });
        case 'ACCOUNT_REGISTERED':
            return Object.assign({}, state, {
                registered: true
            });
        case 'LOGIN_ACCOUNT':
            return Object.assign({}, state, {
                loggedIn: false
            });
        case 'ACCOUNT_LOGGEDIN':
            return Object.assign({}, state, {
                loggedIn: true,
                user: action.response.user
            });
        case 'ACCOUNT_LOGGEDOUT':
            return Object.assign({}, state, {
                loggedIn: false,
                loggedOut: true,
                user: undefined
            });
        case 'RESETPASSWORD_ACCOUNT':
            return Object.assign({}, state, {
                passwordReset: false
            });
        case 'ACCOUNT_PASSWORDRESET':
            return Object.assign({}, state, {
                passwordReset: true
            });
        case Account.ActivateAccount:
            return Object.assign({}, state, {
                activated: false
            });
        case Account.AccountActivated:
            return Object.assign({}, state, {
                activated: true
            });
        case 'ACCOUNT_AUTH_VERIFIED':
            return Object.assign({}, state, {
                loggedIn: true,
                user: action.response.user
            });
        case 'PROFILE_SAVED':
            var u = Object.assign({}, action.response.user);
            u.settings = Object.assign({}, u.settings);
            u.settings.optionSettings = Object.assign({}, u.settings.optionSettings);
            return Object.assign({}, state, {
                user: u
            });
        case 'ACCOUNT_LINK_RESPONSE':
            u = Object.assign({}, action.response.user);
            u.patreon = action.response.status;
            return Object.assign({}, state, {
                accountLinked: true,
                user: u
            });
        case 'CLEAR_LINK_STATUS':
            return Object.assign({}, state, {
                accountLinked: undefined
            });
        case 'ACCOUNT_UNLINKED':
            var user = state.user;

            if (user) {
                user.patreon = undefined;
            }

            return Object.assign({}, state, {
                accountLinked: undefined,
                user: user
            });
        case 'view/changeViewSetting': {
            // Copy rather than change in place: the game board selects optionSettings as a
            // whole, and only redraws when it gets a new object.
            const settings = Object.assign({}, state.user.settings);
            if (action.setting === 'cardSize') {
                settings.cardSize = action.value;
            } else {
                settings.optionSettings = Object.assign({}, settings.optionSettings, {
                    [action.setting]: action.value
                });
            }
            return Object.assign({}, state, {
                user: Object.assign({}, state.user, { settings })
            });
        }
    }

    return state;
}
