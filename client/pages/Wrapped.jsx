import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from 'react-bootstrap';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useParams } from 'react-router-dom';
import classNames from 'classnames';

import DieIcon from '../Components/GameBoard/DieIcon';
import AlertPanel from '../Components/Site/AlertPanel';
import { loadYearReview } from '../redux/actions';
import { imageUrl } from '../util';
import { colourOf, yearSlides } from '../yearSlides.mjs';
import './Wrapped.scss';

const monthNames = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December'
];

const Months = ({ months }) => {
    const most = Math.max(...months, 1);

    return (
        <ol className='wrapped-months' aria-label='Games each month'>
            {months.map((games, i) => (
                <li key={monthNames[i]} title={`${monthNames[i]}: ${games}`}>
                    <span
                        className='wrapped-bar'
                        style={{ height: `${Math.round((games / most) * 100)}%` }}
                    />
                    <span aria-hidden='true'>{monthNames[i][0]}</span>
                    <span className='visually-hidden'>{`${monthNames[i]}: ${games}`}</span>
                </li>
            ))}
        </ol>
    );
};

// How much each type of dice was played
const DiceShares = ({ dice }) => (
    <ul className='wrapped-dice-shares'>
        {dice.map(({ magic, share }) => (
            <li key={magic} className={`colour-${magic}`}>
                <DieIcon die={{ magic, level: 'power' }} />
                <span className='wrapped-dice-name'>{magic}</span>
                <span className='wrapped-dice-bar'>
                    <span style={{ width: `${share}%` }} />
                </span>
                <span>{share}%</span>
            </li>
        ))}
    </ul>
);

// A line with its numbers picked out, but not those in players' names
const numbers = /(?<![\w-])(\d+(?:,\d{3})*(?:%|st|nd|rd|th)?)(?![\w-])/;
const Line = ({ text }) => (
    <p>{text.split(numbers).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))}</p>
);

const Slide = ({ slide, cardOf, onClick }) => {
    const artOf = (name) => {
        const card = cardOf(name);
        return card && imageUrl(card.imageStub || card.stub);
    };
    const colour = colourOf(slide, cardOf(slide.art?.[0]));
    const art = (slide.art || []).map((name) => ({ name, url: artOf(name) })).filter((a) => a.url);
    const backdrop = art[0]?.url || (slide.backdrop && artOf(slide.backdrop));

    return (
        <section
            className={`wrapped-slide wrapped-${slide.id} colour-${colour}`}
            aria-live='polite'
            onClick={onClick}
        >
            {backdrop && (
                <div
                    className={classNames('wrapped-backdrop', { alone: !art.length })}
                    style={{ backgroundImage: `url("${backdrop}")` }}
                />
            )}
            {slide.logo && (
                <div className='wrapped-logo'>
                    <img src='/android-chrome-512x512.png' alt='' />
                    Ashteki
                </div>
            )}
            {art.length > 0 && (
                <div className={classNames('wrapped-art', { several: art.length > 1 })}>
                    {art.map(({ name, url }) => (
                        <img key={name} src={url} alt={name} />
                    ))}
                </div>
            )}
            {slide.die && (
                <div className='wrapped-art wrapped-die'>
                    <DieIcon die={{ magic: slide.die, level: 'power' }} />
                </div>
            )}
            <div className='wrapped-text'>
                {slide.kicker && <div className='wrapped-kicker'>{slide.kicker}</div>}
                <h1>
                    {slide.big && <span className='wrapped-big'>{slide.big}</span>}
                    <span className='wrapped-title'>{slide.title}</span>
                </h1>
                {slide.lines.map((line) => (
                    <Line key={line} text={line} />
                ))}
                {slide.rows && (
                    <dl>
                        {slide.rows.map(([name, value]) => (
                            <div key={name}>
                                <dt>{name}</dt>
                                <dd>{value}</dd>
                            </div>
                        ))}
                    </dl>
                )}
                {slide.dice && <DiceShares dice={slide.dice} />}
                {slide.months && <Months months={slide.months} />}
            </div>
        </section>
    );
};

// The user's year in review, a slide at a time (/wrapped/2026)
const Wrapped = () => {
    const { year } = useParams();
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const cards = useSelector((state) => state.cards.cards);
    const username = useSelector((state) => state.account.user?.username);
    // on a page load, Application restores the login after this page's effects have run
    const hasToken = useSelector((state) => !!state.auth.token);
    const loggedOut = !hasToken && !localStorage.getItem('refreshToken');
    const [loaded, setLoaded] = useState();
    const [index, setIndex] = useState(0);

    useEffect(() => {
        if (!hasToken) {
            return;
        }

        let current = true;
        setLoaded(undefined);
        setIndex(0);
        dispatch(loadYearReview(year)).then((response) => {
            if (current) {
                setLoaded(response || {});
            }
        });

        return () => {
            current = false;
        };
    }, [dispatch, hasToken, year]);

    const slides = useMemo(
        () =>
            loaded?.community ? yearSlides(loaded.review, loaded.community, year, username) : [],
        [loaded, year, username]
    );
    const cardsByName = useMemo(
        () => new Map(Object.values(cards || {}).map((card) => [card.name, card])),
        [cards]
    );
    const cardOf = (name) => cardsByName.get(name);

    const last = slides.length - 1;
    const move = useCallback(
        (by) => setIndex((shown) => Math.min(Math.max(shown + by, 0), Math.max(last, 0))),
        [last]
    );
    useEffect(() => {
        const onKeyDown = (event) => {
            if (event.key === 'ArrowRight') {
                move(1);
            } else if (event.key === 'ArrowLeft') {
                move(-1);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [move]);

    if (loggedOut) {
        return (
            <div className='lobby-card'>
                <div className='lobby-header'>Your {year}</div>
                <p>
                    <Link to='/login'>Log in</Link> to see your year in Ashes.
                </p>
            </div>
        );
    }

    if (!loaded) {
        return <div>Loading your year...</div>;
    }

    if (!slides.length) {
        return <AlertPanel type='info' message={`There is no year in review for ${year}.`} />;
    }

    // the last slide leads to the home page
    const next = () => (index < last ? move(1) : navigate('/'));
    const onSlideClick = () => {
        // not at the end of selecting some text
        if (!window.getSelection()?.toString()) {
            next();
        }
    };

    return (
        <div className='wrapped'>
            <div className='wrapped-progress'>
                {slides.map(({ id, title }, i) => (
                    <button
                        key={id}
                        type='button'
                        className={classNames({ seen: i <= index })}
                        aria-label={`Slide ${i + 1} of ${slides.length}: ${title}`}
                        aria-current={i === index ? 'step' : undefined}
                        onClick={() => setIndex(i)}
                    />
                ))}
            </div>
            {/* a new element for each, so that each one appears */}
            <Slide
                key={slides[index].id}
                slide={slides[index]}
                cardOf={cardOf}
                onClick={onSlideClick}
            />
            <div className='wrapped-buttons'>
                <Button variant='dark' disabled={index === 0} onClick={() => move(-1)}>
                    Back
                </Button>
                <Button variant='primary' onClick={next}>
                    {index === last ? 'Home' : index ? 'Next' : 'Start'}
                </Button>
            </div>
        </div>
    );
};

export default Wrapped;
