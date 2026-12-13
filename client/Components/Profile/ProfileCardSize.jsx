import React from 'react';
import { Col, Row } from 'react-bootstrap';

import Panel from '../Site/Panel';
import CardSizeSelector from './CardSizeSelector';

const ProfileCardSize = ({ selectedCardSize, onCardSizeSelected }) => {
    return (
        <Panel title='Card Image Size'>
            <Row>
                <Col>
                    <CardSizeSelector
                        selectedCardSize={selectedCardSize}
                        onCardSizeSelected={onCardSizeSelected}
                    />
                </Col>
            </Row>
        </Panel>
    );
};

export default ProfileCardSize;
