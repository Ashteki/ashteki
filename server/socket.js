const logger = require('./log');
const EventEmitter = require('events');
const jwt = require('jsonwebtoken');
const Sentry = require('@sentry/node');

const User = require('./models/User');

// events sent before the login has been looked up wait for it: how many, and for how long
const MostWaiting = 20;
const LongestWaitMs = 10000;

class Socket extends EventEmitter {
    constructor(socket, options = {}) {
        super();

        this.socket = socket;
        this.user = socket.request.user && new User(socket.request.user);
        this.configService = options.configService;
        this.waiting = [];

        socket.on('error', this.onError.bind(this));
        socket.on('authenticate', this.onAuthenticate.bind(this));
        socket.on('disconnect', this.onDisconnect.bind(this));
        socket.on('ping', this.onPing.bind(this));
    }

    get id() {
        return this.socket.id;
    }

    // Commands
    registerEvent(event, callback) {
        this.socket.on(event, this.onSocketEvent.bind(this, callback));
    }

    joinChannel(channelName) {
        this.socket.join(channelName);
    }

    leaveChannel(channelName) {
        this.socket.leave(channelName);
    }

    send(message, ...args) {
        this.socket.emit(message, ...args);
    }

    disconnect() {
        this.socket.disconnect();
    }

    // Events
    onSocketEvent(callback, ...args) {
        if (!this.user) {
            // a client can send one as soon as it connects
            if (this.waiting.length < MostWaiting) {
                this.waiting.push({ callback, args, at: Date.now() });
            }

            return;
        }

        const report = (err) => {
            logger.info(err);
            Sentry.captureException(err, { extra: { extra: args } });
        };

        try {
            const result = callback(this, ...args);
            // an async handler fails by rejecting, which the catch below would not see
            if (result && typeof result.catch === 'function') {
                result.catch(report);
            }
        } catch (err) {
            report(err);
        }
    }

    // Once the user is logged in: handles what they sent meanwhile
    handleWaiting() {
        const waiting = this.waiting;
        this.waiting = [];
        for (const { callback, args, at } of waiting) {
            if (Date.now() - at < LongestWaitMs) {
                this.onSocketEvent(callback, ...args);
            }
        }
    }

    onAuthenticate(token) {
        jwt.verify(token, this.configService.getValue('secret'), (err, user) => {
            if (err) {
                return;
            }

            this.socket.request.user = user;

            this.emit('authenticate', this, user);
        });
    }

    onDisconnect(reason) {
        this.emit('disconnect', this, reason);
    }

    onError(err) {
        logger.info(`Socket.IO error: ${err}. Socket ID ${this.socket.id}`);
    }

    onPing(cb) {
        if (typeof cb === 'function') cb();
    }
}

module.exports = Socket;
