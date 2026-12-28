describe('tournament words and form values', function () {
    beforeAll(async function () {
        this.text = await import('../../client/eventText.mjs');
    });

    it('says when registration has closed though the tournament has not started', function () {
        const event = { status: 'registration', entry: 'open', startsAt: '2027-01-10T12:00:00Z' };
        const at = (day, changes) =>
            this.text.eventStatusText({ ...event, ...changes }, new Date(Date.UTC(2027, 0, day)));

        expect(at(5)).toBe('Registration open');
        expect(at(11)).toBe('Registration closed');
        expect(at(5, { registrationCloses: '2027-01-04T12:00:00Z' })).toBe('Registration closed');
        expect(at(11, { startsAt: null })).toBe('Registration open');
        expect(at(5, { entry: 'invite' })).toBe('Invite only');
        expect(at(11, { status: 'running' })).toBe('Running');
    });

    it('gives the same settings back from the form', function () {
        const settings = {
            name: 'Cup',
            description: '',
            entry: 'invite',
            league: 'phx-2027',
            maxPlayers: 8,
            decks: 'optional',
            reveal: 'open',
            startsAt: '2027-07-10T12:30:00.000Z',
            registrationCloses: null,
            deckDeadline: '2027-01-09T00:00:00.000Z',
            game: {
                gameFormat: 'precon',
                ranked: false,
                clockType: 'chess',
                gameTimeLimit: 45
            }
        };
        const event = { ...settings, slug: 'cup', status: 'draft' };

        expect(this.text.settingsOf(this.text.formOf(event))).toEqual(settings);
    });

    it('describes the games', function () {
        const game = { gameFormat: 'constructed', ranked: true };
        expect(this.text.gameText({ ...game, clockType: 'chess', gameTimeLimit: 30 })).toBe(
            'Constructed, ranked, chess clock, 30 minutes'
        );
        expect(this.text.gameText({ ...game, clockType: 'none', gameTimeLimit: null })).toBe(
            'Constructed, ranked'
        );
    });

    it('finds the usernames in a text once each', function () {
        expect(this.text.usernamesIn(' ann, bob\r\n\nann,')).toEqual(['ann', 'bob']);
    });
});
