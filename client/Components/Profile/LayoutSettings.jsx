import React from 'react';
import Panel from '../Site/Panel';
import { Form } from 'react-bootstrap';

const LayoutSettings = ({ formProps }) => {
    return (
        <Panel title='Layout'>
            <Form.Check
                id='leftMode'
                name='gameOptions.leftMode'
                label='Show the prompt area on left'
                type='switch'
                checked={formProps.values.gameOptions.leftMode}
                onChange={formProps.handleChange}
                onBlur={formProps.handleBlur}
            />
            <Form.Check
                id='fullLayout'
                name='gameOptions.fullLayout'
                label='Use full layout (all card piles and hand on the board)'
                type='switch'
                checked={!!formProps.values.gameOptions.fullLayout}
                onChange={formProps.handleChange}
                onBlur={formProps.handleBlur}
            />
            <Form.Check
                id='hoverZoom'
                name='gameOptions.noCardZoom'
                label='Zoom cards on hover'
                type='switch'
                checked={!formProps.values.gameOptions.noCardZoom}
                onChange={(event) =>
                    formProps.setFieldValue('gameOptions.noCardZoom', !event.target.checked)
                }
                onBlur={formProps.handleBlur}
            />
            <Form.Check
                id='stickyZoom'
                name='gameOptions.noStickyZoom'
                label='Long press a card to keep it zoomed'
                type='switch'
                checked={!formProps.values.gameOptions.noStickyZoom}
                onChange={(event) =>
                    formProps.setFieldValue('gameOptions.noStickyZoom', !event.target.checked)
                }
                onBlur={formProps.handleBlur}
            />
            <Form.Check
                id='manualAlts'
                name='gameOptions.manualAlts'
                label="Don't use alt arts by default"
                type='switch'
                checked={formProps.values.gameOptions.manualAlts}
                onChange={formProps.handleChange}
                onBlur={formProps.handleBlur}
            />
        </Panel>
    );
};

export default LayoutSettings;
