import React from 'react';
import CardImage from './CardImage';
import attackIcon from '../../assets/img/attack-icon.png';
import medIcon from '../../assets/img/meditate-icon.png';
import passIcon from '../../assets/img/pass-icon.png';
import classNames from 'classnames';

import './CardZoom.scss';
import './Cardlog.scss';
import DieIcon from './DieIcon';
import { useSelector } from 'react-redux';

const CardLogEx = ({ items, onMouseOut, onMouseOver }) => {
    const owner = useSelector(
        (state) => state.lobby.currentGame.players[state.lobby.currentGame.owner]
    );
    if (!items) {
        return null;
    }

    const renderItem = (item, last = false) => {
        const actionClass = 'action-' + item.type;

        if (item.type === 'attack') {
            return (
                <div key={item.id} className='log-card'>
                    <div className='x-large cardlog-icon'>
                        <img className='log-icon' title='Attack!' src={attackIcon} />
                    </div>
                    <div className='log-info'>
                        {item.p} <span className={actionClass}>attacks</span> {item.obj.name}
                    </div>
                </div>
            );
        }
        if (item.type === 'med') {
            return (
                <div key={item.id} className='log-card'>
                    <div className='x-large cardlog-icon'>
                        <img
                            className='log-icon'
                            title={item.obj.name + ' meditates'}
                            src={medIcon}
                        />
                    </div>
                    <div className='log-info'>
                        {item.obj.name} <span className={actionClass}>meditates</span>
                    </div>
                </div>
            );
        }

        if (item.type === 'pass') {
            return (
                <div key={item.id} className='log-card'>
                    <div className='x-large cardlog-icon'>
                        <img
                            className='log-icon'
                            title={item.obj.name + ' passes'}
                            src={passIcon}
                        />
                    </div>
                    <div className='log-info'>
                        {item.obj.name} <span className={actionClass}>passes</span>
                    </div>
                </div>
            );
        }

        if (item.obj.type === 'die') {
            const die = item.obj;
            return (
                <div key={item.id} className='log-card'>
                    <div className='x-large cardlog-icon'>
                        <DieIcon key={'cld-' + die.uuid} die={die} />
                    </div>
                    <div className='log-info'>
                        {item.p} <span className={actionClass}>uses</span> dice power
                    </div>
                </div>
            );
        }

        if (['des', 'dis'].includes(item.type)) {
            const card = item.obj;
            return (
                <>
                    <div
                        key={item.id}
                        className='log-card dx'
                        onMouseOut={() => onMouseOut && onMouseOut(item.obj)}
                        onMouseOver={() => onMouseOver && onMouseOver(item.obj)}
                    >
                        <CardImage card={item.obj} noIndex={true} />
                        <div className='log-info'>
                            {card.name} is {item.type === 'des' ? 'destroyed' : 'discarded'}
                        </div>
                    </div>
                </>
            );
        }

        // now it's a card
        if (!item.obj.id) return '';

        const actionText = item.type === 'play' ? 'plays' : 'uses';
        let className = classNames('log-card', {
            'other-player': item.p && item.p !== owner.name
        });
        return (
            <div
                key={item.id}
                className={className}
                onMouseOut={() => onMouseOut && onMouseOut(item.obj)}
                onMouseOver={() => onMouseOver && onMouseOver(item.obj)}
            >
                <CardImage card={item.obj} noIndex={true} />
                <div className='log-info'>
                    {item.p} <span className={actionClass}>{actionText}</span> {item.obj.name}
                </div>
            </div>
        );
    };

    return <div className='cardlogex-wrapper'>{items.map((i) => renderItem(i))}</div>;
};

CardLogEx.displayName = 'CardLog';

export default CardLogEx;
