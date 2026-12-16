import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Button } from 'react-bootstrap';
import DeckList from '../Decks/DeckList.jsx';
import { Tab, Tabs, TabList, TabPanel } from 'react-tabs';
import 'react-tabs/style/react-tabs.css';
import './SelectDeckModal.scss';
import { shallowEqual, useDispatch, useSelector } from 'react-redux';
import { loadDecks, loadMyChimeraDecks } from '../../redux/actions/deck.js';
import DeckFilter from '../Decks/DeckFilter.jsx';
import debounce from 'lodash.debounce';
import DeckGrid from '../Decks/DeckGrid.jsx';

const SelectDeckModal = ({
    gameFormat,
    newGameType,
    onClose,
    onDeckSelected,
    onChooseForMe,
    playerIsMe
}) => {
    const user = useSelector((state) => state.account.user);
    const showRestricted = user?.permissions.canVerifyDecks;
    const isSolo = ['standard', 'survival'].includes(gameFormat);

    const allDecks = useSelector(
        (state) => ({
            myDecks: state.cards.decks,
            myChimeraDecks: state.cards.myChimeraDecks,
            standaloneDecks: state.cards.standaloneDecks,
            adventuringPartyDecks: state.cards.adventuringPartyDecks,
            firstAdventureDecks: state.cards.firstAdventureDecks,
            chimeraDecks: state.cards.chimeraDecks,
            pveDecks: state.cards.pveDecks,
            dualDuelDecks: state.cards.dualDuelDecks,
            oneCollectionDecks: state.cards.oneCollectionDecks,
            ascendancyDecks: state.cards.ascendancyDecks,
            dragonbornDecks: state.cards.dragonbornDecks
        }),
        shallowEqual
    );
    const {
        myDecks,
        myChimeraDecks,
        standaloneDecks,
        adventuringPartyDecks,
        firstAdventureDecks,
        chimeraDecks,
        pveDecks,
        dualDuelDecks,
        oneCollectionDecks,
        ascendancyDecks,
        dragonbornDecks
    } = useMemo(() => {
        // restricted precons (unreleased, withdrawn or held back) are only for deck verifiers
        const available = (decks) => decks?.filter((d) => showRestricted || !d.restricted);
        const precons = {};
        for (const [key, decks] of Object.entries(allDecks)) {
            precons[key] = key === 'myDecks' || key === 'myChimeraDecks' ? decks : available(decks);
        }
        return precons;
    }, [allDecks, showRestricted]);
    const [pbFilter, setPbFilter] = useState('');
    const [nameFilter, setNameFilter] = useState('');
    const [showFaves, setShowFaves] = useState(false);
    const dispatch = useDispatch();
    let showChooseForMe = true;

    useEffect(() => {
        const filter = [
            { name: 'pb', value: pbFilter },
            { name: 'name', value: nameFilter },
            { name: 'favourite', value: showFaves }
        ];
        const pagingDetails = {
            pageSize: 50,
            page: 1,
            sort: 'lastUpdated',
            sortDir: 'desc',
            filter: filter
        };

        if (newGameType === 'chimera' && !playerIsMe) {
            dispatch(loadMyChimeraDecks(pagingDetails));
        } else {
            dispatch(loadDecks(pagingDetails));
        }
    }, [nameFilter, pbFilter, showFaves, dispatch, newGameType, playerIsMe]);

    let onNameChange = debounce((event) => {
        event.preventDefault();
        event.stopPropagation();
        setNameFilter(event.target.value);
    }, 500);

    let onPbChange = (event) => {
        setPbFilter(event.target.value);
    };

    const handleFaveChange = () => {
        setShowFaves(!showFaves);
    };

    let deckList = null;
    let setIndex = 0;
    if (['constructed', 'hl2pvp'].includes(gameFormat) || (isSolo && playerIsMe)) {
        deckList = (
            <Tabs>
                <TabList>
                    <Tab>My Decks</Tab>
                    <Tab>Ascendancy Precons</Tab>
                    <Tab>Reborn Precons</Tab>
                    <Tab>Red Rains Precons</Tab>
                    <Tab>Adventuring Party</Tab>
                    <Tab>Dual Duel</Tab>
                    {isSolo && playerIsMe && <Tab>One Collection Battlebox</Tab>}
                </TabList>
                <TabPanel>
                    <Button onClick={() => onChooseForMe(0)}>Choose for me</Button>
                    <DeckFilter
                        onNameChange={onNameChange}
                        onPbChange={onPbChange}
                        handleFaveChange={handleFaveChange}
                        showButtons={false}
                    />

                    <DeckList onDeckSelected={onDeckSelected} decks={myDecks} showWinRate={true} />
                </TabPanel>
                <TabPanel>
                    <Button onClick={() => onChooseForMe(11)}>Choose for me</Button>
                    <DeckList decks={ascendancyDecks} onDeckSelected={onDeckSelected} />
                </TabPanel>
                <TabPanel>
                    <Button onClick={() => onChooseForMe(1)}>Choose for me</Button>
                    <DeckList decks={standaloneDecks} onDeckSelected={onDeckSelected} />
                </TabPanel>
                <TabPanel>
                    <Button onClick={() => onChooseForMe(6)}>Choose for me</Button>
                    <DeckList decks={pveDecks} onDeckSelected={onDeckSelected} />
                </TabPanel>
                <TabPanel>
                    <Button onClick={() => onChooseForMe(2)}>Choose for me</Button>
                    <DeckList decks={adventuringPartyDecks} onDeckSelected={onDeckSelected} />
                </TabPanel>
                <TabPanel>
                    <Button onClick={() => onChooseForMe(8)}>Choose for me</Button>
                    <DeckList decks={dualDuelDecks} onDeckSelected={onDeckSelected} />
                </TabPanel>
                {isSolo && playerIsMe && (
                    <TabPanel>
                        <Button onClick={() => onChooseForMe(10)}>Choose for me</Button>
                        <DeckList decks={oneCollectionDecks} onDeckSelected={onDeckSelected} />
                    </TabPanel>
                )}
            </Tabs>
        );
    } else if (gameFormat === 'precon') {
        deckList = (
            <Tabs>
                <TabList>
                    <Tab>Ascendancy Precons</Tab>
                    <Tab>Reborn Precons</Tab>
                    <Tab>Red Rains Precons</Tab>
                </TabList>
                <TabPanel>
                    <Button onClick={() => onChooseForMe(11)}>Choose for me</Button>
                    <DeckList decks={ascendancyDecks} onDeckSelected={onDeckSelected} />
                </TabPanel>
                <TabPanel>
                    <Button onClick={() => onChooseForMe(1)}>Choose for me</Button>
                    <DeckList decks={standaloneDecks} onDeckSelected={onDeckSelected} />
                </TabPanel>
                <TabPanel>
                    <Button onClick={() => onChooseForMe(6)}>Choose for me</Button>
                    <DeckList decks={pveDecks} onDeckSelected={onDeckSelected} />
                </TabPanel>
            </Tabs>
        );
    } else if (isSolo && newGameType === 'chimera') {
        deckList = (
            <Tabs>
                <TabList>
                    <Tab>Chimera Precons</Tab>
                    <Tab>My Decks</Tab>
                </TabList>
                <TabPanel>
                    {/* <Button onClick={() => onChooseForMe(11)}>Choose for me</Button> */}
                    <DeckGrid decks={chimeraDecks} onDeckSelected={onDeckSelected} />
                </TabPanel>
                <TabPanel>
                    {/* <Button onClick={() => onChooseForMe(0)}>Choose for me</Button> */}
                    <DeckFilter
                        onNameChange={onNameChange}
                        onPbChange={onPbChange}
                        handleFaveChange={handleFaveChange}
                        showButtons={false}
                    />

                    <DeckList onDeckSelected={onDeckSelected} decks={myChimeraDecks} />
                </TabPanel>
            </Tabs>
        );
    } else if (isSolo && newGameType === 'dragonborn') {
        deckList = (
            <div>
                {showChooseForMe && <Button onClick={() => onChooseForMe(7)}>Choose for me</Button>}
                <DeckGrid decks={dragonbornDecks} onDeckSelected={onDeckSelected} />
            </div>
        );
    } else {
        let decks = null;
        switch (gameFormat) {
            // case 'standard':
            // case 'survival':
            //     setIndex = 5;
            //     decks = chimeraDecks;
            //     showChooseForMe = allowPremium;
            //     break;
            case 'firstadventure':
                setIndex = 4;
                decks = firstAdventureDecks;
                break;
            case 'aparty':
                setIndex = 2;
                decks = adventuringPartyDecks;
                break;
            case 'onecollection':
                setIndex = 10;
                decks = oneCollectionDecks;
                break;
        }

        deckList = (
            <div>
                {showChooseForMe && (
                    <Button onClick={() => onChooseForMe(setIndex)}>Choose for me</Button>
                )}
                <DeckGrid decks={decks} onDeckSelected={onDeckSelected} />
            </div>
        );
    }

    return (
        <Modal show={true} onHide={onClose} className='select-deck-modal'>
            <Modal.Header closeButton>
                <Modal.Title>Select Deck</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                <div>{deckList}</div>
            </Modal.Body>
        </Modal>
    );
};

SelectDeckModal.displayName = 'SelectDeckModal';

export default SelectDeckModal;
