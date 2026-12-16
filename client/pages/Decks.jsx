import React, { useEffect, useMemo, useState } from 'react';
import { shallowEqual, useSelector, useDispatch } from 'react-redux';
import { Col, Row } from 'react-bootstrap';
import DeckList from '../Components/Decks/DeckList';
import ViewDeck from '../Components/Decks/ViewDeck';
import ApiStatus from '../Components/Site/ApiStatus';
import { Decks } from '../redux/types';
import { clearApiStatus, loadDecks, selectDeck } from '../redux/actions';
import { Tab, TabList, TabPanel, Tabs } from 'react-tabs';
import DeckTypeInfo from '../Components/Decks/DeckTypeInfo';
import DeckFilter from '../Components/Decks/DeckFilter';
import debounce from 'lodash.debounce';
import './Decks.scss';
import { PaginationControl } from 'react-bootstrap-pagination-control';
import DeckListEx from '../Components/Decks/DeckListEx';

const DecksComponent = () => {
    const dispatch = useDispatch();
    const apiState = useSelector((state) => {
        const retState = state.api[Decks.DeleteDeck];

        if (retState && retState.success) {
            retState.message = 'Deck deleted successfully';

            setTimeout(() => {
                dispatch(clearApiStatus(Decks.DeleteDeck));
            }, 1000);
        }

        return retState;
    });
    const [tabIndex, setTabIndex] = useState(0);
    const onDuplicate = () => {
        setTabIndex(0);
    };
    const showRestricted = useSelector((state) => state.account.user?.permissions?.canVerifyDecks);
    const allDecks = useSelector(
        (state) => ({
            myDecks: state.cards.decks,
            standaloneDecks: state.cards.standaloneDecks,
            adventuringPartyDecks: state.cards.adventuringPartyDecks,
            firstAdventureDecks: state.cards.firstAdventureDecks,
            pveDecks: state.cards.pveDecks,
            dualDuelDecks: state.cards.dualDuelDecks,
            oneCollectionDecks: state.cards.oneCollectionDecks,
            ascendancyDecks: state.cards.ascendancyDecks
        }),
        shallowEqual
    );
    const myDecks = allDecks.myDecks;
    // restricted precons (unreleased, withdrawn or held back) are only for deck verifiers.
    // Memoised: standaloneDecks is an effect dependency below, so it must keep its identity.
    const available = (decks) => decks?.filter((d) => showRestricted || !d.restricted);
    const standaloneDecks = useMemo(
        () => available(allDecks.standaloneDecks),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [allDecks.standaloneDecks, showRestricted]
    );
    const adventuringPartyDecks = available(allDecks.adventuringPartyDecks);
    const firstAdventureDecks = available(allDecks.firstAdventureDecks);
    const pveDecks = available(allDecks.pveDecks);
    const dualDuelDecks = available(allDecks.dualDuelDecks);
    const oneCollectionDecks = available(allDecks.oneCollectionDecks);
    const ascendancyDecks = available(allDecks.ascendancyDecks);
    const [pbFilter, setPbFilter] = useState('');
    const [nameFilter, setNameFilter] = useState('');
    const [showFaves, setShowFaves] = useState(false);
    const [pageNumber, setPageNumber] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    const { numDecks, selectedDeck, deckReload } = useSelector(
        (state) => ({
            numDecks: state.cards.numDecks,
            selectedDeck: state.cards.selectedDeck,
            deckReload: state.cards.deckReload
        }),
        shallowEqual
    );

    useEffect(() => {
        const filter = [
            { name: 'pb', value: pbFilter },
            { name: 'name', value: nameFilter },
            { name: 'favourite', value: showFaves }
        ];
        const pagingDetails = {
            pageSize: pageSize,
            page: pageNumber,
            sort: 'lastUpdated',
            sortDir: 'desc',
            filter: filter
        };

        dispatch(loadDecks(pagingDetails));
    }, [
        nameFilter,
        pbFilter,
        showFaves,
        dispatch,
        deckReload,
        standaloneDecks,
        pageNumber,
        pageSize
    ]);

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
    const onPageClick = (page) => {
        setPageNumber(page);
    };

    const onTabChange = (index, lastIndex, event) => {
        setTabIndex(index);
        let deck = null;
        switch (index) {
            case 0:
                deck = myDecks[0];
                break;
            case 1: // ascendancy
                deck = ascendancyDecks[0];
                break;
            case 2:
                deck = standaloneDecks[0];
                break;
            case 3:
                deck = pveDecks[0];
                break;
            case 4:
                deck = firstAdventureDecks[0];
                break;
            case 5:
                deck = adventuringPartyDecks[0];
                break;
            case 6:
                deck = dualDuelDecks[0];
                break;
            case 7: // oneCollection
                deck = oneCollectionDecks[0];
                break;
        }
        dispatch(selectDeck(deck));
    };

    return (
        <div className='decks-container'>
            <div className='full-height'>
                <div className='lobby-card'>
                    <Col sm={12}>
                        <ApiStatus
                            state={apiState}
                            onClose={() => dispatch(clearApiStatus(Decks.DeleteDeck))}
                        />
                    </Col>

                    {/* <div className='lobby-header'> Decks</div> */}
                    <Tabs onSelect={onTabChange} selectedIndex={tabIndex}>
                        <TabList>
                            <Tab>My Decks</Tab>
                            <Tab>Ascendancy Precons</Tab>
                            <Tab>Reborn Precons</Tab>
                            <Tab>Red Rains Precons</Tab>
                            <Tab>First Adventure</Tab>
                            <Tab>Adventuring Party</Tab>
                            <Tab>Dual Duel</Tab>
                            <Tab>One Collection Battlebox</Tab>
                        </TabList>
                        <TabPanel>
                            <Row>
                                <Col>
                                    <DeckFilter
                                        onNameChange={onNameChange}
                                        onPbChange={onPbChange}
                                        handleFaveChange={handleFaveChange}
                                        showButtons={true}
                                        onPageSizeChange={(e) => setPageSize(e.target.value)}
                                    />
                                </Col>
                            </Row>
                            <Row>
                                <Col lg={6}>
                                    <DeckList
                                        decks={myDecks}
                                        showWinRate={true}
                                        allowInvalidSelection={true}
                                    />
                                    {myDecks?.length > 0 && (
                                        <div className='pagination-wrapper'>
                                            <PaginationControl
                                                page={pageNumber}
                                                between={4}
                                                total={numDecks}
                                                limit={pageSize}
                                                changePage={(page) => {
                                                    onPageClick(page);
                                                }}
                                                ellipsis={1}
                                            />
                                        </div>
                                    )}
                                </Col>
                                <Col lg={6}>
                                    {selectedDeck && (
                                        <ViewDeck
                                            deck={selectedDeck}
                                            onDuplicate={onDuplicate}
                                            allowEdit={true}
                                        />
                                    )}
                                </Col>
                            </Row>
                        </TabPanel>
                        <TabPanel>
                            <Row>
                                <Col>
                                    <DeckTypeInfo deckType='ascendancy' />
                                    <DeckListEx decks={ascendancyDecks} />
                                </Col>
                            </Row>
                        </TabPanel>
                        <TabPanel>
                            <Row>
                                <Col>
                                    <DeckTypeInfo deckType='precon' />
                                    <DeckListEx decks={standaloneDecks} />
                                </Col>
                            </Row>
                        </TabPanel>
                        <TabPanel>
                            <Row>
                                <Col>
                                    <DeckTypeInfo deckType='pveDecks' />
                                    <DeckListEx decks={pveDecks} />
                                </Col>
                            </Row>
                        </TabPanel>
                        <TabPanel>
                            <Row>
                                <Col>
                                    <DeckTypeInfo deckType='firstadventure' />
                                    <DeckListEx decks={firstAdventureDecks} />
                                </Col>
                            </Row>
                        </TabPanel>
                        <TabPanel>
                            <Row>
                                <Col>
                                    <DeckTypeInfo deckType='aparty' />
                                    <DeckListEx decks={adventuringPartyDecks} />
                                </Col>
                            </Row>
                        </TabPanel>
                        <TabPanel>
                            <Row>
                                <Col>
                                    <DeckTypeInfo deckType='dualduel' />
                                    <DeckListEx decks={dualDuelDecks} />
                                </Col>
                            </Row>
                        </TabPanel>
                        <TabPanel>
                            <Row>
                                <Col>
                                    <DeckTypeInfo deckType='onecollection' />
                                    <DeckListEx decks={oneCollectionDecks} />
                                </Col>
                            </Row>
                        </TabPanel>
                    </Tabs>
                </div>
            </div>
        </div>
    );
};

DecksComponent.displayName = 'Decks';

export default DecksComponent;
