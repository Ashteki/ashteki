// Words and form values for tournaments. Dependency-free so test/client can load it.

export const statusText = {
    draft: 'Draft',
    registration: 'Registration open',
    running: 'Running',
    finished: 'Finished',
    cancelled: 'Cancelled'
};

export const playerStatusText = {
    invited: 'Invited',
    declined: 'Not playing',
    registered: 'Registered',
    dropped: 'Dropped out',
    removed: 'Removed'
};

export const formatText = {
    constructed: 'Constructed',
    precon: 'Precon decks',
    aparty: 'Adventuring Party',
    onecollection: 'One Collection'
};

export const clockText = {
    none: 'No time limit',
    chess: 'Chess clock',
    timer: 'Shared clock'
};

export const decksText = {
    required: 'Submitted before the start',
    optional: 'Can be submitted before the start',
    none: 'Not submitted'
};

export const revealText = {
    closed: 'Closed: Shown when the tournament finishes',
    round: 'By round: Shown once the first round closes',
    open: 'Open: Shown when the tournament starts'
};

export function gameText(game) {
    const clock = clockText[game.clockType];

    return [
        formatText[game.gameFormat],
        game.ranked ? 'ranked' : 'casual',
        game.gameTimeLimit ? `${clock.toLowerCase()}, ${game.gameTimeLimit} minutes` : null
    ]
        .filter(Boolean)
        .join(', ');
}

/**
 * The status of a tournament in words. Registration can have closed though the tournament hasn't
 * started.
 */
export function eventStatusText({ status, entry, startsAt, registrationCloses }, now = new Date()) {
    if (status !== 'registration') {
        return statusText[status];
    }

    if (entry === 'invite') {
        return 'Invite only';
    }

    const closes = registrationCloses || startsAt;
    return closes && new Date(closes) <= now ? 'Registration closed' : statusText.registration;
}

const pad = (n) => String(n).padStart(2, '0');

// A date as a datetime-local field has it, in the viewer's time zone
export function toField(date) {
    if (!date) {
        return '';
    }

    const d = new Date(date);
    return (
        `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
        `T${pad(d.getHours())}:${pad(d.getMinutes())}`
    );
}

export const fromField = (value) => (value ? new Date(value).toISOString() : null);

const dateFields = ['startsAt', 'registrationCloses', 'deckDeadline'];

const newEvent = {
    name: '',
    description: '',
    entry: 'open',
    league: '',
    maxPlayers: '',
    decks: 'required',
    reveal: 'closed',
    game: { gameFormat: 'constructed', ranked: true, clockType: 'chess', gameTimeLimit: 30 }
};

// The settings form's values for a tournament, or for a new one
export function formOf(event) {
    const form = {};
    for (const [field, value] of Object.entries(newEvent)) {
        form[field] = event?.[field] ?? value;
    }

    form.game = { ...form.game, gameTimeLimit: form.game.gameTimeLimit || 30 };
    for (const field of dateFields) {
        form[field] = toField(event?.[field]);
    }

    return form;
}

// The settings to send from the form's values
export function settingsOf(form) {
    const settings = { ...form };
    for (const field of dateFields) {
        settings[field] = fromField(form[field]);
    }

    return settings;
}

// The usernames in a text of them, separated by commas or line breaks
export function usernamesIn(text) {
    return [
        ...new Set(
            text
                .split(/[\n,]+/)
                .map((name) => name.trim())
                .filter(Boolean)
        )
    ];
}
