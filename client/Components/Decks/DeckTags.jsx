import React, { useMemo, useRef, useState } from 'react';
import { Overlay, Popover } from 'react-bootstrap';
import { useDispatch, useSelector } from 'react-redux';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faHeart, faPlus, faXmark } from '@fortawesome/free-solid-svg-icons';
import classNames from 'classnames';
import { loadDeckTags, setDeckTags } from '../../redux/actions';
import {
    AllDecks,
    Favourites,
    Untagged,
    addTag,
    matchTags,
    removeTag,
    tagChoice,
    tagColour,
    tagColours
} from './deckTagRules.mjs';
import './DeckTags.scss';

// The colours of the user's tags, from the tag counts
const useTagColours = () => {
    const tagCounts = useSelector((state) => state.cards.deckTags);
    return useMemo(() => tagColours((tagCounts?.tags || []).map((t) => t.name)), [tagCounts]);
};

const TagDot = ({ name }) => {
    const colours = useTagColours();
    return (
        <span className='deck-tag-dot' style={{ backgroundColor: tagColour(name, colours) }}></span>
    );
};

// A deck's tags, as small labels in a deck list row
export const DeckTagLabels = ({ tags }) => {
    if (!tags?.length) {
        return null;
    }

    return (
        <span className='deck-tag-labels'>
            {tags.map((t) => (
                <span key={t} className='deck-tag'>
                    <TagDot name={t} />
                    {t}
                </span>
            ))}
        </span>
    );
};

// The buttons above the user's deck list that show all decks, favourites, one tag or the
// untagged decks. `choice` is one of the choices in deckTagRules.mjs.
export const DeckTagChips = ({ choice, onChange }) => {
    const counts = useSelector((state) => state.cards.deckTags);
    const tags = counts?.tags || [];

    const chip = (value, label, count, icon) => (
        <button
            key={value}
            type='button'
            className={classNames('deck-tag-chip', { active: choice === value })}
            aria-pressed={choice === value}
            onClick={() => onChange(value)}
        >
            {icon}
            {label}
            {count !== undefined && <span className='deck-tag-count'>{count}</span>}
        </button>
    );

    return (
        <div className='deck-tag-chips' role='group' aria-label='Show decks'>
            {chip(AllDecks, 'All decks', counts?.total)}
            {chip(
                Favourites,
                'Favourites',
                counts?.favourites,
                <FontAwesomeIcon icon={faHeart} className='deck-tag-heart' />
            )}
            {tags.map((t) => chip(tagChoice(t.name), t.name, t.count, <TagDot name={t.name} />))}
            {tags.length > 0 && chip(Untagged, 'Untagged', counts?.untagged)}
        </div>
    );
};

// The tags of one of the user's decks, with buttons to take one off and to add or make one
export const DeckTagEditor = ({ deck }) => {
    const dispatch = useDispatch();
    const tagCounts = useSelector((state) => state.cards.deckTags);
    const knownTags = (tagCounts?.tags || []).map((t) => t.name);
    const [show, setShow] = useState(false);
    const [typed, setTyped] = useState('');
    const [saving, setSaving] = useState(false);
    const target = useRef(null);
    const tags = deck.tags || [];
    const allTags = [...knownTags, ...tags.filter((t) => !knownTags.includes(t))];
    const { matches, isNew } = matchTags(allTags, typed);

    const save = async (newTags) => {
        if (newTags === tags || saving) {
            return;
        }

        setSaving(true);
        try {
            await dispatch(setDeckTags(deck, newTags));
            dispatch(loadDeckTags());
        } finally {
            setSaving(false);
        }
    };

    const toggle = (name) =>
        save(tags.includes(name) ? removeTag(tags, name) : addTag(tags, name, allTags));

    const create = () => {
        save(addTag(tags, typed, allTags));
        setTyped('');
    };

    const onKeyDown = (event) => {
        if (event.key !== 'Enter') {
            return;
        }

        event.preventDefault();
        if (isNew) {
            create();
        } else if (matches.length === 1) {
            toggle(matches[0]);
            setTyped('');
        }
    };

    return (
        <div className='deck-tag-editor'>
            {tags.map((t) => (
                <span key={t} className='deck-tag'>
                    <TagDot name={t} />
                    {t}
                    <button
                        type='button'
                        className='deck-tag-remove'
                        aria-label={`Remove the ${t} tag`}
                        title='Remove tag'
                        disabled={saving}
                        onClick={() => save(removeTag(tags, t))}
                    >
                        <FontAwesomeIcon icon={faXmark} />
                    </button>
                </span>
            ))}
            <button
                ref={target}
                type='button'
                className='deck-tag-add'
                aria-expanded={show}
                onClick={() => setShow(!show)}
            >
                <FontAwesomeIcon icon={faPlus} /> Tag
            </button>
            <Overlay
                target={target.current}
                show={show}
                placement='bottom-start'
                rootClose
                onHide={() => setShow(false)}
            >
                <Popover className='deck-tag-popover'>
                    <Popover.Body>
                        <input
                            className='form-control form-control-sm'
                            autoFocus
                            placeholder='Find or create a tag'
                            aria-label='Find or create a tag'
                            maxLength={30}
                            value={typed}
                            onChange={(event) => setTyped(event.target.value)}
                            onKeyDown={onKeyDown}
                        />
                        <div className='deck-tag-options'>
                            {matches.map((t) => (
                                <label key={t} className='deck-tag-option'>
                                    <input
                                        type='checkbox'
                                        checked={tags.includes(t)}
                                        disabled={saving}
                                        onChange={() => toggle(t)}
                                    />
                                    <TagDot name={t} />
                                    {t}
                                </label>
                            ))}
                            {allTags.length === 0 && !typed && (
                                <div className='deck-tag-hint'>
                                    Type a name to make your first tag
                                </div>
                            )}
                        </div>
                        {isNew && (
                            <button
                                type='button'
                                className='deck-tag-create'
                                disabled={saving}
                                onClick={create}
                            >
                                <FontAwesomeIcon icon={faPlus} /> Create &ldquo;{typed.trim()}
                                &rdquo;
                            </button>
                        )}
                    </Popover.Body>
                </Popover>
            </Overlay>
        </div>
    );
};
