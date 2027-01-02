describe('year in review slides', function () {
    let yearSlides, colourOf, ordinal, deckTitle;

    beforeAll(async function () {
        ({ yearSlides, colourOf, ordinal, deckTitle } =
            await import('../../client/yearSlides.mjs'));
    });

    // a year without games, as server/yearReview.js gives it
    const play = (changes = {}) => ({
        games: 0,
        wins: 0,
        months: Array(12).fill(0),
        minutes: 0,
        longestStreak: 0,
        phoenixborn: { different: 0, top: [] },
        decks: { different: 0, top: [] },
        cards: { played: 0, different: 0, top: [] },
        diceSpent: 0,
        meditated: 0,
        attacks: 0,
        ...changes
    });
    const none = { games: 0, wins: 0 };
    const solo = (changes) => ({
        ...play(),
        chimeras: { ...none, top: [] },
        survival: { games: 0 },
        dragonborn: { ...none, top: [] },
        bot: none,
        ...changes
    });
    const review = (changes) => ({
        ...play(),
        leagues: { phx: none, ffl: none },
        tournaments: none,
        opponents: { different: 0 },
        solo: solo(),
        ...changes
    });
    const community = {
        games: 2944,
        players: 578,
        minutes: 97719,
        diceSpent: 163317,
        phoenixborn: [{ name: 'Noah Redmoon' }],
        cards: { top: [{ name: 'Reverberate' }] },
        solo: {
            games: 9269,
            minutes: 120749,
            phoenixborn: [{ name: 'Harold Westraven' }],
            foes: [{ name: 'The Corpse of Viros' }]
        }
    };
    const slidesOf = (year) => yearSlides(year, community, '2026', 'me');
    const ids = (year) => slidesOf(year).map(({ id }) => id);
    const slide = (year, id) => slidesOf(year).find((each) => each.id === id);
    const text = (year) => JSON.stringify(slidesOf(year));

    const top = (name, games, wins, rank = 1, of = 40) => ({
        name,
        games,
        wins,
        rank: { rank, of }
    });
    // plays both, mostly against people
    const active = () =>
        review({
            games: 176,
            wins: 124,
            minutes: 5030,
            longestStreak: 13,
            gamesRank: { rank: 8, of: 223 },
            closestWin: { lifeLeft: 1, opponent: 'cat' },
            fastestWin: { minutes: 10, opponent: 'dan' },
            busiestDay: { date: '2026-12-14', games: 8 },
            phoenixborn: {
                different: 24,
                top: [top('Tash Cantasita', 22, 20, 2, 17)],
                best: { name: 'Tash Cantasita', games: 22, wins: 20 }
            },
            decks: {
                different: 62,
                top: [{ name: 'Silver Sword', phoenixborn: 'Brennen', games: 15, wins: 12 }]
            },
            cards: {
                played: 2402,
                top: [{ name: 'Light Swordsman', plays: 79, games: 37 }],
                signature: { name: 'Summon Cinder Spirit', plays: 120, games: 62 }
            },
            opponents: {
                different: 38,
                rival: { name: 'ann', games: 28, wins: 22 },
                toughest: { name: 'bob', games: 18, wins: 9 }
            },
            leagues: { phx: { games: 12, wins: 9 }, ffl: none },
            solo: solo({ games: 2, wins: 2, bot: { games: 2, wins: 2 } })
        });
    // plays much against Chimeras, and mostly loses; a few lost games against people
    const losing = () =>
        review({
            games: 5,
            opponents: { different: 5, rival: { name: 'ann', games: 1, wins: 0 } },
            solo: solo({
                games: 120,
                wins: 18,
                minutes: 4786,
                longestStreak: 2,
                gamesRank: { rank: 60, of: 454 },
                busiestDay: { date: '2026-06-20', games: 5 },
                phoenixborn: {
                    different: 19,
                    top: [top('Lulu Firststone', 16, 2, 5, 38)],
                    best: { name: 'Tristan Darkwater', games: 6, wins: 2 }
                },
                cards: { played: 917, top: [{ name: 'Rising Horde', plays: 38, games: 12 }] },
                chimeras: {
                    games: 120,
                    wins: 18,
                    top: [
                        { name: 'The Siege of Lordswall', games: 41, wins: 7 },
                        { name: 'The Corpse of Viros', games: 21, wins: 2 }
                    ],
                    hardestWin: { name: 'The Corpse of Viros', level: 'H', stage: 1 }
                }
            })
        });

    it('tells of a year of games against people', function () {
        expect(ids(active())).toEqual([
            'cover',
            'intro',
            'phoenixborn',
            'deck',
            'card',
            'opponents',
            'leagues',
            'moments',
            'numbers',
            'summary',
            'community',
            'favourites'
        ]);
        expect(slide(active(), 'intro').big).toBe('178');
        expect(slide(active(), 'intro').lines).toContain(
            'You played the 8th most games against people on the site'
        );
        expect(slide(active(), 'phoenixborn').lines).toEqual([
            '22 games, 20 wins',
            'The 2nd most games with them on the site',
            'You played 24 different Phoenixborn'
        ]);
    });

    it('leads with the computer for who played it most, and is kind about losses', function () {
        const year = losing();

        expect(ids(year).slice(1, 5)).toEqual(['intro', 'phoenixborn', 'card', 'chimera']);
        expect(slide(year, 'intro').lines).toContain(
            "You're in the top 14% of players by solo games"
        );
        expect(slide(year, 'phoenixborn').lines[0]).toBe('16 games');
        expect(slide(year, 'chimera').lines).toEqual([
            'You won 18 of them',
            'You met The Siege of Lordswall most: 41 times',
            'Your hardest win: The Corpse of Viros, Heroic 1'
        ]);
        // a best with a third of its games won, a rival played once, a streak of 2, one moment
        expect(text(year)).not.toContain('Tristan Darkwater');
        expect(ids(year)).not.toContain('opponents');
        expect(ids(year)).not.toContain('moments');
        expect(text(year)).not.toMatch(/lost|loss/i);
    });

    it('goes straight to the site for a player with few games', function () {
        const year = review({
            games: 1,
            minutes: 30,
            leagues: { phx: { games: 1, wins: 0 }, ffl: none }
        });

        expect(ids(year)).toEqual(['cover', 'intro', 'community', 'favourites']);
        expect(slide(year, 'intro').title).toBe('game of Ashes');
    });

    it("has the site's slides alone for a player without games", function () {
        expect(ids(null)).toEqual(['cover', 'community', 'favourites']);
        expect(slide(null, 'cover').title).toBe('The year in Ashes');
        expect(slide(null, 'community').big).toBe('12,213');
        expect(slide(null, 'community').lines[0]).toBe('578 players, and 152 days of play');
    });

    it('has the dice most often in the deck, after the card', function () {
        const year = active();
        year.dice = {
            games: 8,
            top: [
                { magic: 'charm', games: 6, dice: 30 },
                { magic: 'time', games: 1, dice: 5 }
            ]
        };
        const dice = slide(year, 'dice');

        expect(ids(year).slice(4, 6)).toEqual(['card', 'dice']);
        expect(dice.title).toBe('Charm');
        expect(dice.lines).toEqual(['In your deck in 75% of your games']);
        expect(dice.dice).toEqual([
            { magic: 'charm', share: 75 },
            { magic: 'time', share: 13 }
        ]);
        expect(colourOf(dice)).toBe('charm');

        year.dice.games = 2;
        expect(ids(year)).not.toContain('dice');
    });

    it("has the site's favourite dice", function () {
        const dice = { games: 9, top: [{ magic: 'natural', games: 5, dice: 20 }] };
        const favourites = yearSlides(null, { ...community, dice }, '2026').at(-1);

        expect(favourites.rows.at(-1)).toEqual(['Dice', 'Natural']);
    });

    it('has the Dragonborn, survival and the bot', function () {
        const year = review({
            solo: solo({
                games: 400,
                chimeras: { games: 3, wins: 0, top: [{ name: 'Viros', games: 3, wins: 0 }] },
                survival: { games: 2, best: { name: 'The Siege of Lordswall', score: 813 } },
                dragonborn: {
                    games: 41,
                    wins: 1,
                    top: [{ name: 'Scatha Kalani', games: 41, wins: 1 }],
                    hardestWin: { name: 'Scatha Kalani', threat: 0 }
                },
                bot: { games: 5, wins: 2 }
            })
        });

        expect(slide(year, 'chimera').lines).toEqual([
            'Your best survival score was 813, against The Siege of Lordswall'
        ]);
        expect(slide(year, 'dragonborn').lines).toEqual(['And you beat one!']);
        expect(slide(year, 'bot').lines).toEqual(['You played it 5 times', 'And won twice']);
    });

    it("names the Chimera rather than 'Chimera' in the best moments", function () {
        const year = review({
            solo: solo({
                games: 10,
                longestStreak: 4,
                cards: { played: 60, top: [] },
                closestWin: {
                    lifeLeft: 2,
                    opponent: 'Chimera',
                    opponentPhoenixborn: 'The Corpse of Viros'
                }
            })
        });

        expect(slide(year, 'moments').rows).toEqual([
            ['Winning streak', '4 games'],
            ['Closest win', '2 life left, against The Corpse of Viros']
        ]);
    });

    it('starts with a cover', function () {
        const [cover] = slidesOf(active());

        expect(cover.big).toBe('2026');
        expect(cover.title).toBe("me's year in Ashes");
        expect(cover.logo).toBe(true);
    });

    it("has a colour for every slide, and a Phoenixborn's or card's magic for theirs", function () {
        expect(slidesOf(active()).every((each) => !!colourOf(each))).toBe(true);

        const card = slide(active(), 'card');
        expect(colourOf(card, { magicCost: { basic: 1, 'charm:class': 1 } })).toBe('charm');
        expect(colourOf(card, { dice: ['time'] })).toBe('time');
        expect(colourOf(card, { magicCost: { basic: 2 } })).toBe(colourOf(card));
        expect(
            colourOf(slide(active(), 'phoenixborn'), { effectMagicCost: { 'natural:class': 1 } })
        ).toBe('natural');
        expect(colourOf(slide(active(), 'deck'), { dice: ['time'] })).not.toBe('time');
    });

    it('puts a card behind each slide without one', function () {
        const [, ...slides] = slidesOf(active());

        expect(slides.every(({ art, backdrop }) => !!art !== !!backdrop)).toBe(true);
        expect(slide(active(), 'intro').backdrop).toBe('Tash Cantasita');
        expect(slide(active(), 'community').backdrop).toBe('The Corpse of Viros');
    });

    it("has no other player's name on the summary, which is for sharing", function () {
        expect(JSON.stringify(slide(active(), 'summary'))).not.toMatch(/ann|bob|cat|dan/);
        expect(slide(active(), 'summary').title).toBe('me');
    });

    it('writes places and decks without a name', function () {
        expect([1, 2, 3, 4, 11, 12, 21, 22, 103].map(ordinal)).toEqual([
            '1st',
            '2nd',
            '3rd',
            '4th',
            '11th',
            '12th',
            '21st',
            '22nd',
            '103rd'
        ]);
        expect(deckTitle({ name: 'New Deck', phoenixborn: 'Jessa Na Ni' })).toBe(
            'Your Jessa Na Ni deck'
        );
        expect(deckTitle({ phoenixborn: 'Jessa Na Ni' })).toBe('Your Jessa Na Ni deck');
    });
});
