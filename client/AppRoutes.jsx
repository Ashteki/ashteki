import React from 'react';
import { Navigate, Route, Routes, useSearchParams } from 'react-router-dom';

import AddDeck from './pages/AddDeck';
import EditDeck from './pages/EditDeck';

import Activation from './pages/Activation';
import BanlistAdmin from './pages/BanlistAdmin';
import BlockList from './pages/profile/BlockList';
import Decks from './pages/Decks';
import ForgotPassword from './pages/ForgotPassword';
import Login from './pages/LoginContainer';
import Logout from './pages/Logout';
import NodesAdmin from './pages/NodesAdmin';
import NotFound from './pages/NotFound';
import Discord from './pages/Discord';
import Patreon from './pages/Patreon';
import Profile from './pages/profile/Profile';
import Register from './pages/Register';
import ResetPassword from './pages/ResetPassword';
import Security from './pages/profile/Security.jsx';
import Unauthorised from './pages/Unauthorised';
import UserAdmin from './pages/UserAdmin';
import ImportDeck from './Components/Decks/ImportDeck';
import GameLobby from './Components/Games/GameLobby';
import GameReport from './pages/GameReport';
import GameBoard from './Components/GameBoard/GameBoard.jsx';
import FAQ from './pages/faq';
import CardsPage from './pages/CardsPage';
import Results from './pages/Results';
import EventPage from './pages/EventPage';
import Events from './pages/Events';
import LeaguePage from './pages/LeaguePage';
import ManageEvent, { NewEvent } from './pages/ManageEvent';
import TaggedGames from './pages/admin/TaggedGames';
import UserAltAdmin from './pages/UserAltAdmin';
import CardStatsAdmin from './pages/CardStatsAdmin';
import ChimeraPage from './pages/ChimeraPage';
import LinkDeck from './Components/Decks/LinkDeck';
import SharedDeck from './pages/SharedDeck';
import MyDecks from './pages/MyDecks';
import PreconDecks from './pages/PreconDecks';
import PublishedDecks from './pages/PublishedDecks';
import Wrapped from './pages/Wrapped';

const AppRoutes = ({ currentGame, user }) => {
    const [searchParams] = useSearchParams();
    const getParam = (key) => searchParams.get(key) || undefined;

    const requirePermission = (permission, element) => {
        if (!permission) {
            return element;
        }

        if (!user || !user.permissions?.[permission]) {
            return <Unauthorised />;
        }

        return element;
    };

    return (
        <Routes>
            <Route
                path='/'
                element={
                    currentGame?.started ? <GameBoard /> : <GameLobby gameId={getParam('gameId')} />
                }
            />
            <Route
                path='/play'
                element={
                    currentGame?.started ? <GameBoard /> : <GameLobby gameId={getParam('gameId')} />
                }
            />

            <Route
                path='/activation'
                element={<Activation id={getParam('id')} token={getParam('token')} />}
            />
            <Route
                path='/banlist'
                element={requirePermission(
                    'canManageBanlist',
                    <BanlistAdmin permission='canManageBanlist' />
                )}
            />
            <Route path='/blocklist' element={<BlockList />} />
            <Route path='/cards' element={<CardsPage />} />
            <Route
                path='/decks'
                element={
                    <Decks>
                        <MyDecks />
                    </Decks>
                }
            />
            <Route path='/decks/add' element={<AddDeck isChimera={getParam('chimera')} />} />
            <Route path='/decks/edit' element={<EditDeck deckId={getParam('deckId')} />} />
            <Route path='/decks/import' element={<ImportDeck />} />
            <Route path='/decks/link' element={<LinkDeck />} />
            <Route
                path='/decks/precons'
                element={
                    <Decks>
                        <PreconDecks />
                    </Decks>
                }
            />
            <Route
                path='/decks/published'
                element={
                    <Decks>
                        <PublishedDecks />
                    </Decks>
                }
            />
            <Route path='/decks/shared' element={<SharedDeck shareId={getParam('id')} />} />
            <Route
                path='/decks/chimera'
                element={requirePermission('isSupporter', <ChimeraPage />)}
            />

            <Route
                path='/discord'
                element={<Discord code={getParam('code')} state={getParam('state')} />}
            />
            <Route path='/events' element={<Events />} />
            <Route
                path='/events/new'
                element={requirePermission('canManageTournaments', <NewEvent />)}
            />
            <Route path='/events/:slug' element={<EventPage />} />
            <Route path='/events/:slug/manage' element={<ManageEvent />} />
            <Route path='/faq' element={<FAQ />} />
            <Route path='/forgot' element={<ForgotPassword />} />
            <Route path='/games/report' element={<GameReport gameId={getParam('gameId')} />} />
            <Route path='/leagues' element={<Navigate to='/leagues/phx' replace />} />
            <Route path='/leagues/:tag' element={<LeaguePage />} />
            <Route path='/login' element={<Login />} />
            <Route path='/logout' element={<Logout />} />
            <Route path='/nodes' element={requirePermission('canManageNodes', <NodesAdmin />)} />
            <Route path='/patreon' element={<Patreon code={getParam('code')} />} />
            <Route path='/profile' element={<Profile />} />
            <Route path='/register' element={<Register />} />
            <Route
                path='/reset-password'
                element={<ResetPassword id={getParam('id')} token={getParam('token')} />}
            />
            <Route path='/results' element={<Results />} />

            <Route path='/security' element={<Security />} />
            <Route
                path='/taggedgames'
                element={requirePermission('canManageTournaments', <TaggedGames />)}
            />
            <Route path='/users' element={requirePermission('canManageUsers', <UserAdmin />)} />
            <Route
                path='/useralts'
                element={requirePermission('canManageTournaments', <UserAltAdmin />)}
            />
            <Route path='/cardstats' element={requirePermission('isAdmin', <CardStatsAdmin />)} />

            <Route path='/wrapped/:year' element={<Wrapped />} />
            <Route path='*' element={<NotFound />} />
        </Routes>
    );
};

export default AppRoutes;
