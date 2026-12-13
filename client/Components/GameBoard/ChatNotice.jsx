import React, { useEffect, useState } from 'react';

import Messages from './Messages';

import './ChatNotice.scss';

const SHOW_FOR_MS = 6000;

/**
 * While the chat is closed, shows the newest chat message from someone else for a few seconds.
 * Messages that were already there when the chat was closed don't pop up.
 * @param {object} props
 * @param {object[]} props.messages unread chat messages, oldest first
 * @param {() => void} props.onOpenChat
 */
const ChatNotice = ({ messages, onOpenChat, onCardMouseOver, onCardMouseOut }) => {
    const latest = messages[messages.length - 1];
    const [shownUpTo, setShownUpTo] = useState(latest?.mid ?? 0);
    const showing = latest && latest.mid > shownUpTo;

    useEffect(() => {
        if (!showing) {
            return;
        }

        const timer = setTimeout(() => setShownUpTo(latest.mid), SHOW_FOR_MS);
        return () => clearTimeout(timer);
    }, [showing, latest?.mid]);

    if (!showing) {
        return null;
    }

    return (
        <div className='chat-notice' onClick={onOpenChat} title='Open the chat'>
            <Messages
                messages={[latest]}
                onCardMouseOver={onCardMouseOver}
                onCardMouseOut={onCardMouseOut}
            />
        </div>
    );
};

export default ChatNotice;
