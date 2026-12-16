import { combineReducers } from '@reduxjs/toolkit';
import auth from './auth';
import cards from './cards.mjs';
import games from './games';
import api from './api';
import admin from './admin';
import user from './user';
import stats from './stats';
import account from './account';
import lobby from './lobby';
import zoom from './zoom';

const rootReducer = combineReducers({
    auth,
    cards,
    games,
    api,
    admin,
    user,
    account,
    lobby,
    stats,
    zoom
});

export default rootReducer;
