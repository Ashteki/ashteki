import { faHeart, faPlus } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import React from 'react';
import { Button, Col, Form, Row } from 'react-bootstrap';
import { useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';

const DeckFilter = ({
    onNameChange,
    onPbChange,
    handleFaveChange,
    showButtons,
    mode,
    onPageSizeChange
}) => {
    const allCards = useSelector((state) => state.cards.cards);
    const navigate = useNavigate();
    let phoenixbornCards = [];
    const pbType = mode === 'chimera' ? 'Chimera' : 'Phoenixborn';
    for (let c in allCards) {
        if (allCards[c].type == pbType && !allCards[c].restricted) {
            phoenixbornCards.push(allCards[c]);
        }
    }
    phoenixbornCards.sort((a, b) => (a.name < b.name ? -1 : 1));

    const handleAddClick = () => {
        if (mode === 'chimera') {
            navigate('/decks/add?chimera=true');
        } else {
            navigate('/decks/add');
        }
    };

    const allText = mode === 'chimera' ? 'All Chimera' : 'All Phoenixborn';
    return (
        <div>
            <Form onSubmit={(event) => event.preventDefault()}>
                <Row>
                    <Form.Group as={Col} controlId='formGridName'>
                        <Form.Control
                            name='name'
                            type='text'
                            onChange={(event) => {
                                event.persist();
                                onNameChange(event);
                            }}
                            placeholder='Filter by name'
                        />
                    </Form.Group>
                    <Form.Group as={Col} controlId='phoenixborn'>
                        <Form.Control
                            as='select'
                            onChange={(event) => {
                                event.persist();
                                onPbChange(event);
                            }}
                            // value={this.pbid}
                            placeholder={'Filter by PB'}
                        >
                            <option key='-1' value=''>
                                {allText}
                            </option>
                            {phoenixbornCards.map((c, index) => {
                                return (
                                    <option key={index} value={c.stub}>
                                        {c.name}
                                    </option>
                                );
                            })}
                        </Form.Control>
                    </Form.Group>

                    {/* the user's decks pages show favourites as a tag chip instead */}
                    {handleFaveChange && (
                        <Form.Group as={Col} controlId='favourite' xs='1' className='fave-hdr'>
                            <FontAwesomeIcon icon={faHeart} title='Favourites' />
                            <Form.Check // prettier-ignore
                                type='switch'
                                id='custom-switch'
                                onChange={handleFaveChange}
                            />
                        </Form.Group>
                    )}
                    {showButtons && (
                        <>
                            {onPageSizeChange && (
                                <Form.Group as={Col} controlId='pageSize' xs='1'>
                                    <Form.Select onChange={onPageSizeChange}>
                                        <option value='10'>10</option>
                                        <option value='20'>20</option>
                                        <option value='30'>30</option>
                                    </Form.Select>
                                </Form.Group>
                            )}
                            {/* on a narrow screen the buttons have a line of their own */}
                            <Form.Group
                                as={Col}
                                xs={12}
                                md='auto'
                                className='d-flex gap-1 text-nowrap mt-2 mt-md-0'
                            >
                                {mode !== 'chimera' && (
                                    <Link className='btn btn-primary' to='/decks/import'>
                                        <span className='phg-basic-magic'></span> Import
                                    </Link>
                                )}
                                <Button className='btn btn-secondary' onClick={handleAddClick}>
                                    <FontAwesomeIcon icon={faPlus} /> New
                                </Button>
                            </Form.Group>
                        </>
                    )}
                </Row>
            </Form>
        </div>
    );
};

DeckFilter.displayName = 'DeckFilter';
export default DeckFilter;
