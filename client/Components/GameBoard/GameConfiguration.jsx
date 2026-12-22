import React from 'react';
import { Col, Form, Row } from 'react-bootstrap';
import { useDispatch, useSelector } from 'react-redux';
import { changeViewSetting } from '../../redux/actions';
import CardSizeSelector from '../Profile/CardSizeSelector';

const GameConfiguration = ({ optionSettings, onOptionSettingToggle }) => {
    const dispatch = useDispatch();

    // USE ACCOUNT for temporary / in game changes, use AUTH.USER for saved / profile changes
    const leftMode = useSelector((state) => state.account.user.settings.optionSettings?.leftMode);
    const fullLayout = useSelector(
        (state) => state.account.user.settings.optionSettings?.fullLayout
    );
    const selectedCardSize = useSelector((state) => state.account.user.settings.cardSize);
    const noCardZoom = useSelector(
        (state) => state.account.user.settings.optionSettings?.noCardZoom
    );
    const noStickyZoom = useSelector(
        (state) => state.account.user.settings.optionSettings?.noStickyZoom
    );

    return (
        <div>
            <Form>
                <div className='game-configuration'>
                    <div className='advice'>
                        Note: Changes made here will only affect the current game.
                    </div>
                    <Row>
                        <Col lg={6}>
                            <h3>Speed</h3>
                            <Form.Group>
                                <Form.Check
                                    id='confirmOneClick'
                                    name='gameOptions.confirmOneClick'
                                    label='Show a prompt to confirm player actions'
                                    type='switch'
                                    checked={optionSettings.confirmOneClick}
                                    onChange={(event) =>
                                        onOptionSettingToggle(
                                            'confirmOneClick',
                                            event.target.checked
                                        )
                                    }
                                />
                            </Form.Group>
                            <Form.Group>
                                <Form.Check
                                    id='allowAutoCancel'
                                    name='gameOptions.allowAutoCancel'
                                    label="Allow card switching without pressing 'Cancel' button"
                                    type='switch'
                                    checked={optionSettings.allowAutoCancel}
                                    onChange={(event) =>
                                        onOptionSettingToggle(
                                            'allowAutoCancel',
                                            event.target.checked
                                        )
                                    }
                                />
                            </Form.Group>
                            <Form.Group>
                                <Form.Check
                                    id='noAttackAlerts'
                                    name='gameOptions.noAttackAlerts'
                                    label="Don't alert on attacks (useful for blitz games)"
                                    type='switch'
                                    checked={optionSettings.noAttackAlerts}
                                    onChange={(event) =>
                                        onOptionSettingToggle(
                                            'noAttackAlerts',
                                            event.target.checked
                                        )
                                    }
                                />
                            </Form.Group>
                            <h3>Convenience</h3>
                            <Form.Group>
                                <Form.Check
                                    id='alwaysGroupTactics'
                                    name='gameOptions.alwaysGroupTactics'
                                    label='Always trigger Group Tactics without asking'
                                    type='switch'
                                    checked={optionSettings.alwaysGroupTactics}
                                    onChange={(event) =>
                                        onOptionSettingToggle(
                                            'alwaysGroupTactics',
                                            event.target.checked
                                        )
                                    }
                                />
                            </Form.Group>
                            <Form.Group>
                                <Form.Check
                                    id='dontIceTrapOwnUnits'
                                    name='gameOptions.dontIceTrapOwnUnits'
                                    label="Don't prompt to ice trap my own units"
                                    type='switch'
                                    checked={optionSettings.dontIceTrapOwnUnits}
                                    onChange={(event) =>
                                        onOptionSettingToggle(
                                            'dontIceTrapOwnUnits',
                                            event.target.checked
                                        )
                                    }
                                />
                            </Form.Group>
                            <Form.Group>
                                <Form.Check
                                    id='allowEthersightOwnDice'
                                    name='gameOptions.allowEthersightOwnDice'
                                    label='Allow Ethersight to target my dice'
                                    type='switch'
                                    checked={optionSettings.allowEthersightOwnDice}
                                    onChange={(event) =>
                                        onOptionSettingToggle(
                                            'allowEthersightOwnDice',
                                            event.target.checked
                                        )
                                    }
                                />
                            </Form.Group>
                            <Form.Group>
                                <Form.Check
                                    id='orderForcedAbilities'
                                    name='optionSettings.orderForcedAbilities'
                                    label='Prompt to order simultaneous abilities'
                                    type='switch'
                                    checked={optionSettings.orderForcedAbilities}
                                    onChange={(event) =>
                                        onOptionSettingToggle(
                                            'orderForcedAbilities',
                                            event.target.checked
                                        )
                                    }
                                />
                            </Form.Group>
                            <h3>Layout</h3>
                            <Form.Group>
                                <Form.Check
                                    id='leftMode'
                                    name='gameOptions.leftMode'
                                    label='Show the prompt area on left'
                                    type='switch'
                                    checked={leftMode}
                                    onChange={(event) => {
                                        dispatch(
                                            changeViewSetting('leftMode', event.target.checked)
                                        );
                                    }}
                                />
                            </Form.Group>
                            <Form.Group>
                                <Form.Check
                                    id='fullLayout'
                                    name='gameOptions.fullLayout'
                                    label='Use full layout (all card piles and hand on the board)'
                                    type='switch'
                                    checked={!!fullLayout}
                                    onChange={(event) => {
                                        dispatch(
                                            changeViewSetting('fullLayout', event.target.checked)
                                        );
                                    }}
                                />
                            </Form.Group>
                            <Form.Group>
                                <Form.Check
                                    id='hoverZoom'
                                    name='gameOptions.noCardZoom'
                                    label='Zoom cards on hover'
                                    type='switch'
                                    checked={!noCardZoom}
                                    onChange={(event) =>
                                        dispatch(
                                            changeViewSetting('noCardZoom', !event.target.checked)
                                        )
                                    }
                                />
                            </Form.Group>
                            <Form.Group>
                                <Form.Check
                                    id='stickyZoom'
                                    name='gameOptions.noStickyZoom'
                                    label='Long press a card to keep it zoomed'
                                    type='switch'
                                    checked={!noStickyZoom}
                                    onChange={(event) =>
                                        dispatch(
                                            changeViewSetting('noStickyZoom', !event.target.checked)
                                        )
                                    }
                                />
                            </Form.Group>
                            <Form.Group>
                                <Form.Check
                                    id='manualAlts'
                                    name='gameOptions.manualAlts'
                                    label="Don't use alt arts by default"
                                    type='switch'
                                    checked={optionSettings.manualAlts}
                                    onChange={(event) =>
                                        onOptionSettingToggle('manualAlts', event.target.checked)
                                    }
                                />
                            </Form.Group>
                        </Col>
                        <Col lg={6}>
                            <h3>Timers</h3>
                            <div className='bluffTimer'>
                                Bluff Timer (seconds):
                                <Form.Range
                                    name='gameOptions.bluffTimer'
                                    label='Bluff Timer'
                                    min='0'
                                    max='10'
                                    tooltip='on'
                                    value={optionSettings.bluffTimer}
                                    onChange={(event) =>
                                        onOptionSettingToggle('bluffTimer', event.target.value)
                                    }
                                />
                                {optionSettings.bluffTimer} seconds
                            </div>
                            <div className='alertTimer'>
                                Alert Timer (seconds):
                                <Form.Range
                                    name='gameOptions.alertTimer'
                                    label='Alert Timer'
                                    min='0'
                                    max='10'
                                    tooltip='on'
                                    value={optionSettings.alertTimer}
                                    onChange={(event) =>
                                        onOptionSettingToggle('alertTimer', event.target.value)
                                    }
                                />
                                {optionSettings.alertTimer} seconds
                            </div>
                            <h3>Card Size</h3>
                            <CardSizeSelector
                                onCardSizeSelected={(name) => {
                                    dispatch(changeViewSetting('cardSize', name));
                                }}
                                selectedCardSize={selectedCardSize}
                            />
                        </Col>
                    </Row>
                </div>
            </Form>
        </div>
    );
};

GameConfiguration.displayName = 'GameConfiguration';

export default GameConfiguration;
