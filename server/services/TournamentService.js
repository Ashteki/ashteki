const { Leagues, deckList } = require('../leagueGames');
const { TournamentError, refuse } = require('../events/TournamentError');
const PublishedDeckService = require('./PublishedDeckService');
const TournamentRounds = require('./TournamentRounds');
const logger = require('../log.js');
const deckStatus = require('../deckStatus');

const Status = {
    draft: 'draft', // only its organisers see it
    registration: 'registration',
    running: 'running',
    finished: 'finished',
    cancelled: 'cancelled'
};

// what an organiser can do to a tournament, from which statuses
const statusActions = {
    open: { from: [Status.draft], to: Status.registration },
    start: { from: [Status.registration], to: Status.running },
    finish: { from: [Status.running], to: Status.finished },
    cancel: { from: [Status.draft, Status.registration, Status.running], to: Status.cancelled }
};

// what an organiser can do to a player, from which statuses
const playerActions = {
    drop: { from: ['registered'], to: 'dropped' },
    remove: { from: ['invited', 'registered', 'dropped', 'declined'], to: 'removed' },
    restore: { from: ['dropped', 'removed', 'declined'], to: 'registered' }
};

const DeckRules = ['required', 'optional', 'none'];
const Entries = ['open', 'invite'];
// when others see the decks and replays: once it has finished, as each round closes (the decks with
// the first), or from its start. In order, the latest first.
const Reveals = ['closed', 'round', 'open'];
// the precon groups (PreconDataLoader) that each format's decks can come from
const PreconGroups = {
    constructed: [1, 2, 6, 8, 11],
    precon: [1, 6, 11],
    aparty: [2],
    onecollection: [10]
};
const Formats = Object.keys(PreconGroups);
const Clocks = ['none', 'chess', 'timer'];
// how often the players' Discord membership is checked
const MemberCheckMs = 15 * 60 * 1000;
// who the log says made the changes that no one did
const Site = { username: 'Ashteki' };

const isBefore = (now, date) => !date || now < date;

const text = (value) => (typeof value === 'string' ? value.trim() : '');

function readDescription(body) {
    const name = text(body.name);
    if (name.length < 3 || name.length > 80) {
        refuse('The name must have 3 to 80 characters.');
    }

    const description = text(body.description);
    if (description.length > 5000) {
        refuse('The description can have up to 5000 characters.');
    }

    return { name, description };
}

/**
 * A tournament's other settings from what an organiser sent. Throws a TournamentError if they are not
 * all valid.
 */
function readSettings(body) {
    const oneOf = (value, choices) =>
        choices.includes(value) ? value : refuse(`${value} is not one of the choices.`);
    const date = (value, what) => {
        if (!value) {
            return null;
        }

        const read = typeof value === 'string' ? new Date(value) : new Date(NaN);
        return isNaN(read) ? refuse(`The ${what} is not a date.`) : read;
    };
    const number = (value, least, most, what) => {
        const read = Number(value);
        return Number.isInteger(read) && read >= least && read <= most
            ? read
            : refuse(`The ${what} must be a number from ${least} to ${most}.`);
    };

    const league = text(body.league) || null;
    if (league && !/^phx-\d{4}$/.test(league)) {
        refuse('That is not a year of the Phoenix League.');
    }

    const game = body.game || {};
    const clockType = oneOf(game.clockType, Clocks);
    const settings = {
        league,
        entry: oneOf(body.entry, Entries),
        maxPlayers: body.maxPlayers ? number(body.maxPlayers, 2, 256, 'most players') : null,
        startsAt: date(body.startsAt, 'start'),
        registrationCloses: date(body.registrationCloses, 'end of registration'),
        deckDeadline: date(body.deckDeadline, 'deck deadline'),
        decks: oneOf(body.decks, DeckRules),
        reveal: oneOf(body.reveal, Reveals),
        game: {
            gameFormat: oneOf(game.gameFormat, Formats),
            ranked: !!game.ranked,
            clockType,
            gameTimeLimit:
                clockType === 'none' ? null : number(game.gameTimeLimit, 5, 180, 'time limit')
        }
    };

    for (const [field, what] of [
        ['registrationCloses', 'Registration'],
        ['deckDeadline', 'The deck deadline']
    ]) {
        if (settings.startsAt && settings[field] > settings.startsAt) {
            refuse(`${what} can't end after the start.`);
        }
    }

    return settings;
}

// Whether a user can register themselves now, or accept their invitation. player is their record in
// the event, if they have one.
function canRegister(event, player, now) {
    if (
        event.status !== Status.registration ||
        ['registered', 'removed'].includes(player?.status)
    ) {
        return false;
    }

    // an invitation holds until the start, even if it was declined at first
    return (
        !!player?.invited ||
        (event.entry === 'open' && isBefore(now, event.registrationCloses || event.startsAt))
    );
}

// Whether decks can still be submitted, by those that weren't given more time
const isDeckTime = (event, now) =>
    event.status === Status.registration && isBefore(now, event.deckDeadline || event.startsAt);

/**
 * Whether a player can submit or replace their deck now: until the deadline, or the start, or once
 * more after an organiser has reopened it for them
 */
function canSubmitDeck(event, player, now) {
    if (event.decks === 'none' || player?.status !== 'registered') {
        return false;
    }

    return player.deckReopened
        ? [Status.registration, Status.running].includes(event.status)
        : isDeckTime(event, now);
}

/**
 * The tournaments' rules: who may do what, and when. The records are events of kind 'tournament'
 * and their eventPlayers (EventService). Nothing here deletes.
 *
 * Players have to be in the Ashes Discord, so that slots only go to people the organisers can reach.
 * That is checked before they take one, regularly until the end and at the start. Without the Discord
 * settings (DiscordService.isConfigured) no one can link an account, and nothing is checked.
 */
class TournamentService {
    constructor(
        { eventService, userService, deckService, cardService, publishedDecks, discordLinks },
        options = {}
    ) {
        this.eventService = eventService;
        this.userService = userService;
        this.deckService = deckService;
        this.cardService = cardService;
        this.publishedDecks = publishedDecks;
        this.discordLinks = discordLinks;
        this.now = options.now || (() => new Date());
        this.queues = new Map();
        this.rounds = new TournamentRounds(this);
    }

    get events() {
        return this.eventService.events;
    }

    get players() {
        return this.eventService.players;
    }

    static isOrganiser(event, user) {
        return (
            !!user &&
            (event.organisers.some(({ userId }) => userId === String(user.id)) ||
                !!user.permissions?.isAdmin)
        );
    }

    static canCreate(user) {
        return !!user?.permissions?.canManageTournaments;
    }

    // Changes to one event are made one at a time, so that what each one checks stays true
    serially(slug, change) {
        const previous = this.queues.get(slug) || Promise.resolve();
        const next = previous.catch(() => {}).then(change);
        this.queues.set(slug, next);
        const done = () => {
            if (this.queues.get(slug) === next) {
                this.queues.delete(slug);
            }
        };
        next.then(done, done);

        return next;
    }

    // The event, or null if there is none that the user may see
    async find(slug, user) {
        const event = await this.events.findOne({ slug: String(slug), kind: 'tournament' });

        return event &&
            (event.status !== Status.draft || TournamentService.isOrganiser(event, user))
            ? event
            : null;
    }

    async findOrRefuse(slug, user) {
        return (await this.find(slug, user)) || refuse('No such tournament.');
    }

    async findToManage(slug, user) {
        const event = await this.findOrRefuse(slug, user);
        if (!TournamentService.isOrganiser(event, user)) {
            refuse('You are not an organiser of this tournament.');
        }

        return event;
    }

    // Changes an event and adds a line to its log, which its organisers can read
    async change(event, user, action, update, detail) {
        const line = { at: this.now(), by: user.username, action, ...(detail && { detail }) };
        await this.events.updateOne(
            { _id: event._id },
            { ...update, $push: { ...update.$push, log: line } }
        );
    }

    async uniqueSlug(name) {
        const words = name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .slice(0, 60)
            .replace(/^-|-$/g, '');
        const tags = Object.keys(Leagues);
        // the leagues' slugs are theirs, and /events/new is a page
        const isReserved =
            !words ||
            words === 'new' ||
            tags.some((tag) => words === tag || words.startsWith(tag + '-'));
        const base = isReserved ? `tournament-${words}`.replace(/-$/, '') : words;
        for (let i = 1; ; i++) {
            const slug = i === 1 ? base : `${base}-${i}`;
            if (!(await this.events.findOne({ slug }, { projection: { _id: 1 } }))) {
                return slug;
            }
        }
    }

    async create(user, body) {
        if (!TournamentService.canCreate(user)) {
            refuse('You need to be a tournament organiser to create one.');
        }

        const settings = { ...readDescription(body), ...readSettings(body) };
        await this.eventService.index();
        return this.serially('', async () => {
            const slug = await this.uniqueSlug(settings.name);
            const now = this.now();
            await this.events.insertOne({
                slug,
                kind: 'tournament',
                status: Status.draft,
                ...settings,
                organisers: [{ userId: String(user.id), username: user.username }],
                rounds: [],
                created: now,
                log: [{ at: now, by: user.username, action: 'create' }]
            });

            return slug;
        });
    }

    updateSettings(slug, user, body) {
        return this.serially(slug, async () => {
            const event = await this.findToManage(slug, user);
            if ([Status.finished, Status.cancelled].includes(event.status)) {
                refuse('This tournament is over.');
            }

            // the players have registered, and submitted decks, by the other settings
            const settings =
                event.status === Status.running
                    ? readDescription(body)
                    : { ...readDescription(body), ...readSettings(body) };
            const affectsDecks =
                settings.game?.gameFormat !== event.game.gameFormat ||
                Reveals.indexOf(settings.reveal) > Reveals.indexOf(event.reveal);
            if (
                event.status !== Status.running &&
                affectsDecks &&
                (await this.players.findOne({ eventId: event._id, deck: { $exists: true } }))
            ) {
                refuse('The format, and when decks are shown, are fixed once a deck is submitted.');
            }

            const changed = Object.keys(settings).filter(
                (key) => JSON.stringify(settings[key]) !== JSON.stringify(event[key])
            );
            if (changed.length) {
                await this.change(event, user, 'settings', { $set: settings }, changed.join(', '));
            }
        });
    }

    setStatus(slug, user, action) {
        return this.serially(slug, async () => {
            const event = await this.findToManage(slug, user);
            const step = Object.hasOwn(statusActions, action) ? statusActions[action] : undefined;
            if (!step?.from.includes(event.status)) {
                refuse("The tournament can't do that now.");
            }

            if (action === 'start') {
                await this.checkMembersAtStart(event);
                await this.checkStart(event);
            }

            if (action === 'finish' && event.rounds.some(({ closedAt }) => !closedAt)) {
                refuse('Close the last round first.');
            }

            await this.change(event, user, action, { $set: { status: step.to } });
        });
    }

    get needsDiscord() {
        return !!this.discordLinks?.isAvailable;
    }

    // As DiscordLinkService.membershipOf, or refuses if Discord can't say
    async membershipOf(userId) {
        if (!this.needsDiscord) {
            return 'member';
        }

        try {
            return await this.discordLinks.membershipOf(userId);
        } catch (err) {
            logger.error('Could not check a Discord membership: %s', err.message);
            refuse(
                "Discord couldn't be asked who is in the Ashes server. Please try again shortly."
            );
        }
    }

    registeredIn(event) {
        return this.players.find({ eventId: event._id, status: 'registered' }).toArray();
    }

    // Takes a player who isn't in the Ashes Discord out of a tournament that hasn't started. They can
    // register again once they are.
    async loseSlot(event, player) {
        await this.players.updateOne(
            { _id: player._id },
            { $set: { status: 'declined', leftDiscord: true } }
        );
        await this.change(event, Site, 'not in discord', {}, player.username);
    }

    // The organiser gets to look at who is left before starting it without them
    async checkMembersAtStart(event) {
        const missing = [];
        for (const player of await this.registeredIn(event)) {
            if (['none', 'unlinked'].includes(await this.membershipOf(player.userId))) {
                missing.push(player);
            }
        }

        for (const player of missing) {
            await this.loseSlot(event, player);
        }

        if (missing.length) {
            refuse(
                `Not in the Ashes Discord: ${missing.map(({ username }) => username).join(', ')}. ` +
                    'They have lost their places. Check the players, then start it again.'
            );
        }
    }

    /**
     * Checks who has left the Ashes Discord. Before the start they lose their place; after it, the
     * organisers are shown it, as dropping a player affects their opponent. Stops at the first
     * question that Discord doesn't answer.
     */
    async checkMembers() {
        if (!this.needsDiscord) {
            return;
        }

        const events = await this.events
            .find({
                kind: 'tournament',
                status: { $in: [Status.registration, Status.running] }
            })
            .toArray();
        for (const { _id, slug } of events) {
            for (const { userId } of await this.registeredIn({ _id })) {
                const membership = await this.discordLinks.membershipOf(userId);
                await this.serially(slug, () => this.updateMember(slug, userId, membership));
            }
        }
    }

    async updateMember(slug, userId, membership) {
        // they may have changed while Discord was asked
        const event = await this.events.findOne({ slug, kind: 'tournament' });
        const player = await this.playerOf(event, userId);
        if (player?.status !== 'registered') {
            return;
        }

        if (event.status === Status.registration && membership === 'none') {
            await this.loseSlot(event, player);
        } else if (
            event.status === Status.running &&
            !!player.leftDiscord !== (membership === 'none')
        ) {
            await this.players.updateOne(
                { _id: player._id },
                membership === 'none'
                    ? { $set: { leftDiscord: true } }
                    : { $unset: { leftDiscord: '' } }
            );
        }
    }

    startMemberChecks() {
        const run = () =>
            this.checkMembers().catch((err) =>
                logger.error("Could not check the tournaments' players: %s", err.message)
            );
        run();
        setInterval(run, MemberCheckMs).unref();
    }

    async checkStart(event) {
        const registered = await this.registeredIn(event);
        if (registered.length < 2) {
            refuse('It needs at least two players.');
        }

        const without = registered.filter((player) => !player.deck);
        if (event.decks === 'required' && without.length) {
            refuse(
                `No deck from ${without.map(({ username }) => username).join(', ')}. ` +
                    'Reopen their deck, or drop them from the tournament.'
            );
        }
    }

    async findUser(username) {
        const user =
            typeof username === 'string' && username.trim()
                ? await this.userService.getUserByUsername(username.trim())
                : undefined;

        return user && { userId: String(user._id), username: user.username };
    }

    addOrganiser(slug, user, username) {
        return this.serially(slug, async () => {
            const event = await this.findToManage(slug, user);
            const organiser =
                (await this.findUser(username)) || refuse(`There is no user ${username}.`);
            if (!event.organisers.some(({ userId }) => userId === organiser.userId)) {
                const update = { $push: { organisers: organiser } };
                await this.change(event, user, 'add organiser', update, organiser.username);
            }
        });
    }

    removeOrganiser(slug, user, username) {
        return this.serially(slug, async () => {
            const event = await this.findToManage(slug, user);
            const organiser =
                event.organisers.find((o) => o.username === username) ||
                refuse(`${username} is not an organiser.`);
            if (event.organisers.length === 1) {
                refuse('A tournament needs an organiser.');
            }

            const update = { $pull: { organisers: { userId: organiser.userId } } };
            await this.change(event, user, 'remove organiser', update, username);
        });
    }

    playerOf(event, userId) {
        return this.players.findOne({ eventId: event._id, key: `user:${userId}` });
    }

    /**
     * Registers a user, or invites them. One who has been in the event before keeps their record, and
     * one who comes too late to submit a deck is given more time.
     */
    async setPlayer(event, { userId, username }, status) {
        const key = { eventId: event._id, key: `user:${userId}` };
        const changes = { username, status };
        if (status === 'invited') {
            changes.invited = true;
        } else {
            changes.registeredAt = this.now();
            const player = await this.players.findOne(key);
            if (event.decks !== 'none' && !player?.deck && !isDeckTime(event, this.now())) {
                changes.deckReopened = event.status !== Status.draft;
            }
        }

        await this.players.updateOne(
            key,
            { $set: changes, $unset: { leftDiscord: '' }, $setOnInsert: { userId } },
            { upsert: true }
        );
    }

    async checkRoom(event, more = 1) {
        const registered = await this.players.countDocuments({
            eventId: event._id,
            status: 'registered'
        });
        if (event.maxPlayers && registered + more > event.maxPlayers) {
            refuse('The tournament is full.');
        }
    }

    // The event, if the user can take a place in it now, or undefined if they have one
    async findToRegister(slug, user) {
        const event = await this.findOrRefuse(slug, user);
        const player = await this.playerOf(event, user.id);
        if (player?.status === 'registered') {
            return;
        }

        if (player?.status === 'removed') {
            refuse('An organiser has removed you from this tournament.');
        }

        if (!canRegister(event, player, this.now())) {
            refuse('Registration is not open.');
        }

        await this.checkRoom(event);
        return event;
    }

    /**
     * A user registers themselves, or accepts an invitation
     * @returns {Promise<{ discordUrl?: string, discord?: string }|undefined>} what they have to do
     * first, if they aren't registered: approve the link on Discord's page at discordUrl, or join the
     * Ashes server (discord is 'none') or accept its rules ('pending')
     */
    async register(slug, user) {
        const event = await this.findToRegister(slug, user);
        if (!event) {
            return;
        }

        const membership = await this.membershipOf(user.id);
        if (membership === 'unlinked') {
            return { discordUrl: await this.discordLinks.start(user.id, { register: event.slug }) };
        }

        if (membership !== 'member') {
            return { discord: membership };
        }

        return this.serially(slug, async () => {
            // again, as the last place may have gone while Discord was asked
            const event = await this.findToRegister(slug, user);
            if (!event) {
                return;
            }

            await this.setPlayer(
                event,
                { userId: String(user.id), username: user.username },
                'registered'
            );
        });
    }

    // A user declines an invitation, leaves before the start, or drops out after it
    withdraw(slug, user) {
        return this.serially(slug, async () => {
            const event = await this.findOrRefuse(slug, user);
            const player = await this.playerOf(event, user.id);
            if (
                !['invited', 'registered'].includes(player?.status) ||
                ![Status.registration, Status.running].includes(event.status)
            ) {
                refuse('You are not in this tournament.');
            }

            const status = event.status === Status.running ? 'dropped' : 'declined';
            await this.players.updateOne({ _id: player._id }, { $set: { status } });
            // the organisers may have a match of theirs to settle
            if (status === 'dropped') {
                await this.change(event, user, 'drop out', {});
            }
        });
    }

    /**
     * Invites users, or registers those of them in the Ashes Discord straight away
     * @returns {Promise<{ added: string[], unknown: string[], notMembers: string[] }>} those already
     * in are in none of them
     */
    addPlayers(slug, user, usernames, invite) {
        return this.serially(slug, async () => {
            const event = await this.findToManage(slug, user);
            const statuses = [
                Status.draft,
                Status.registration,
                ...(invite ? [] : [Status.running])
            ];
            if (!statuses.includes(event.status)) {
                refuse("Players can't be added now.");
            }

            if (!Array.isArray(usernames) || usernames.length > 256) {
                refuse('Those are not usernames.');
            }

            const unknown = [];
            const notMembers = [];
            const users = new Map();
            for (const name of usernames) {
                const found = await this.findUser(name);
                if (!found) {
                    unknown.push(String(name));
                    continue;
                }

                const player = await this.playerOf(event, found.userId);
                const isIn =
                    player?.status === 'registered' || (invite && player?.status === 'invited');
                if (isIn || users.has(found.userId)) {
                    continue;
                }

                if (invite || (await this.membershipOf(found.userId)) === 'member') {
                    users.set(found.userId, found);
                } else {
                    notMembers.push(found.username);
                }
            }

            if (users.size && !invite) {
                await this.checkRoom(event, users.size);
            }

            for (const found of users.values()) {
                await this.setPlayer(event, found, invite ? 'invited' : 'registered');
            }

            const added = [...users.values()].map(({ username }) => username);
            if (added.length) {
                await this.change(
                    event,
                    user,
                    invite ? 'invite' : 'add players',
                    {},
                    added.join(', ')
                );
            }

            return { added, unknown, notMembers };
        });
    }

    // An organiser drops, removes or restores a player, or lets them submit a deck once more
    changePlayer(slug, user, username, action) {
        return this.serially(slug, async () => {
            const event = await this.findToManage(slug, user);
            const player =
                (await this.players.findOne({ eventId: event._id, username: String(username) })) ||
                refuse(`${username} is not in the tournament.`);
            if ([Status.finished, Status.cancelled].includes(event.status)) {
                refuse('This tournament is over.');
            }

            if (action === 'reopenDeck') {
                if (event.decks === 'none' || player.status !== 'registered') {
                    refuse('They have no deck to submit.');
                }

                await this.players.updateOne({ _id: player._id }, { $set: { deckReopened: true } });
            } else {
                const step = Object.hasOwn(playerActions, action)
                    ? playerActions[action]
                    : undefined;
                if (!step?.from.includes(player.status)) {
                    refuse(`${username} can't be changed that way now.`);
                }

                if (action === 'restore') {
                    await this.checkRoom(event);
                    if ((await this.membershipOf(player.userId)) !== 'member') {
                        refuse(
                            `${username} has to link their Discord account, and be in the Ashes Discord.`
                        );
                    }

                    await this.setPlayer(event, player, step.to);
                } else {
                    await this.players.updateOne(
                        { _id: player._id },
                        { $set: { status: step.to } }
                    );
                }
            }

            await this.change(event, user, action, {}, player.username);
        });
    }

    // The deck a user chose in the deck picker: a precon, a published deck, or one of their own
    async chosenDeck(event, user, deckId, isPrecon, cards) {
        if (isPrecon) {
            const deck = await this.deckService.getPreconDeckById(deckId);
            return PreconGroups[event.game.gameFormat].includes(deck?.precon_group) ? deck : null;
        }

        if (event.game.gameFormat !== 'constructed') {
            refuse('This tournament is played with precon decks.');
        }

        if (PublishedDeckService.isShareId(deckId)) {
            return this.publishedDecks.getPlayable(deckId, user, cards);
        }

        const deck = typeof deckId === 'string' ? await this.deckService.getById(deckId) : null;
        return deck?.username === user.username ? deck : null;
    }

    /**
     * Submits a copy of a deck, in place of any before. Changing the deck later changes nothing here.
     */
    submitDeck(slug, user, deckId, isPrecon) {
        return this.serially(slug, async () => {
            const event = await this.findOrRefuse(slug, user);
            const player = await this.playerOf(event, user.id);
            if (!canSubmitDeck(event, player, this.now())) {
                refuse("You can't submit a deck now.");
            }

            const cards = await this.cardService.getAllCards();
            const chosen =
                (await this.chosenDeck(event, user, deckId, isPrecon, cards)) ||
                refuse('That deck was not found.');
            // a copy, as a precon is shared by everyone who loads it
            const deck = structuredClone(chosen);
            const isKnown = [...deck.cards, ...deck.phoenixborn].every(({ id }) => cards[id]);
            if (
                !isKnown ||
                ['chimera', 'dragonborn'].includes(deck.mode) ||
                !deckStatus(deck, cards).legalToPlay
            ) {
                refuse('That deck is not legal to play.');
            }

            if (deck.restricted || PublishedDeckService.restrictedNames(deck, cards).length) {
                refuse('That deck has cards that are not released yet.');
            }

            await this.players.updateOne(
                { _id: player._id },
                {
                    $set: { deck: { ...deckList(deck), submitted: this.now() } },
                    $unset: { deckReopened: '' }
                }
            );
        });
    }

    // Tournaments for the list: everyone's but others' drafts, the soonest or latest first
    async list(user) {
        const events = await this.events
            .find({ kind: 'tournament' }, { projection: { log: 0, description: 0 } })
            .toArray();
        const visible = events.filter(
            (event) => event.status !== Status.draft || TournamentService.isOrganiser(event, user)
        );
        const players = await this.players
            .find(
                { eventId: { $in: visible.map((event) => event._id) } },
                { projection: { eventId: 1, userId: 1, status: 1 } }
            )
            .toArray();

        return visible
            .sort((a, b) => (b.startsAt || b.created) - (a.startsAt || a.created))
            .map((event) => {
                const own = players.filter(({ eventId }) => String(eventId) === String(event._id));
                return {
                    slug: event.slug,
                    name: event.name,
                    status: event.status,
                    entry: event.entry,
                    startsAt: event.startsAt,
                    registrationCloses: event.registrationCloses,
                    maxPlayers: event.maxPlayers,
                    game: event.game,
                    organisers: event.organisers.map(({ username }) => username),
                    players: own.filter(({ status }) => status === 'registered').length,
                    myStatus: user && own.find(({ userId }) => userId === String(user.id))?.status
                };
            });
    }

    // What the user may see of a tournament, or null
    async view(slug, user) {
        const event = await this.find(slug, user);
        if (!event) {
            return null;
        }

        const isOrganiser = TournamentService.isOrganiser(event, user);
        const isRevealed =
            event.status === Status.finished ||
            (event.status === Status.running &&
                (event.reveal === 'open' ||
                    (event.reveal === 'round' && event.rounds.some(({ closedAt }) => closedAt))));
        const records = await this.players
            .find({ eventId: event._id })
            .sort({ registeredAt: 1, _id: 1 })
            .toArray();
        const discordNames =
            isOrganiser && this.needsDiscord
                ? await this.discordLinks.namesOf(records.map(({ userId }) => userId))
                : new Map();
        const players = records.map((player) => {
            const isMe = !!user && player.userId === String(user.id);
            return {
                username: player.username,
                status: player.status,
                isMe,
                ...((isOrganiser || isMe) && {
                    deckReopened: !!player.deckReopened,
                    leftDiscord: !!player.leftDiscord
                }),
                ...(isOrganiser && { discordName: discordNames.get(player.userId) }),
                ...((isOrganiser || isMe || isRevealed) && { deck: player.deck })
            };
        });
        const me = players.find(({ isMe }) => isMe);
        const now = this.now();
        const { _id, kind, rounds, cut, log, organisers, created, ...settings } = event; // eslint-disable-line no-unused-vars

        return {
            event: {
                ...settings,
                organisers: organisers.map(({ username }) => username),
                isOrganiser,
                needsDiscord: this.needsDiscord,
                canRegister:
                    !!user &&
                    canRegister(
                        event,
                        records.find(({ userId }) => userId === String(user.id)),
                        now
                    ),
                canSubmitDeck: canSubmitDeck(event, me, now),
                ...(isOrganiser && { log })
            },
            ...(await this.rounds.view(event, user, isOrganiser)),
            // others see only who is playing or has
            players: players.filter(
                ({ status, isMe }) =>
                    isOrganiser || isMe || ['registered', 'dropped'].includes(status)
            )
        };
    }
}

module.exports = { TournamentError, TournamentService };
