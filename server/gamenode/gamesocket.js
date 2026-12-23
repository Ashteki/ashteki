const EventEmitter = require('events');

const config = require('config');
const logger = require('../log.js');
const { createRedisClient, subscribe } = require('../redisClient');
const { detectBinary } = require('../util');

class GameSocket extends EventEmitter {
    /**
     * @param {import("../services/ConfigService.js")} configService
     * @param {string} listenAddress
     * @param {string} protocol
     * @param {string} version
     */
    constructor(configService, listenAddress, protocol, version) {
        super();

        this.configService = configService;
        this.listenAddress = listenAddress;
        this.protocol = protocol;
        this.version = version;

        this.nodeName = process.env.SERVER || configService.getValueForSection('gameNode', 'name');

        const redisUrl = process.env.REDIS_URL || configService.getValue('redisUrl');
        this.subscriber = createRedisClient(redisUrl, 'node subscriber');
        this.publisher = createRedisClient(redisUrl, 'node publisher');

        // the hello tells the lobby about this node, after a node, lobby or Redis restart
        subscribe(
            this.subscriber,
            [this.nodeName, 'allnodes'],
            (message, channel) => this.onMessage(channel, message),
            () => this.emit('onGameSync', this.onGameSync.bind(this))
        );

        // card data for the /addcard chat command (a subscribed client can't send other commands)
        this.publisher
            .get('cards')
            .then((cards) => this.emit('onCardData', JSON.parse(cards)))
            .catch((err) => logger.error('Error loading cards from redis', err));
    }

    send(command, arg) {
        let data = '';

        try {
            data = JSON.stringify({
                command: command,
                arg: arg,
                identity: this.nodeName
            });
        } catch (err) {
            logger.error('Failed to stringify node data', err);
            for (let obj of Object.values(detectBinary(arg))) {
                logger.error(`Path: ${obj.path}, Type: ${obj.type}`);
            }

            return;
        }

        this.publisher
            .publish('nodemessage', data)
            .catch((err) => logger.error(`Could not send ${command} to the lobby`, err));
    }

    onGameSync(games) {
        this.send('HELLO', {
            maxGames: config.maxGames,
            version: this.version,
            address: this.listenAddress,
            port:
                process.env.NODE_ENV === 'production'
                    ? 80
                    : process.env.PORT || config.gameNode.socketioPort,
            protocol: this.protocol,
            games: games
        });
    }

    /**
     * @param {string} channel
     * @param {string} msg
     */
    onMessage(channel, msg) {
        if (channel !== 'allnodes' && channel !== this.nodeName) {
            logger.warn(`Message '${msg}' received for unknown channel ${channel}`);
            return;
        }

        let message;
        try {
            message = JSON.parse(msg);
        } catch (err) {
            logger.info(
                `Error decoding redis message. Channel ${channel}, message '${msg}' %o`,
                err
            );
            return;
        }

        switch (message.command) {
            case 'PING':
                this.send('PONG');
                break;
            case 'STARTGAME':
                this.emit('onStartGame', message.arg);
                break;
            case 'SPECTATOR':
                this.emit('onSpectator', message.arg.game, message.arg.user);
                break;
            case 'CONNECTFAILED':
                this.emit('onFailedConnect', message.arg.gameId, message.arg.username);
                break;
            case 'CLOSEGAME':
                this.emit('onCloseGame', message.arg.gameId);
                break;
            case 'RESTART':
                // Exiting is how the node restarts: the host (Render) starts the
                // process again. Games running on this node are lost.
                logger.warn(`Node ${this.nodeName} told to restart, exiting`);
                process.exit(1);
                break;
            case 'LOBBYHELLO':
                this.emit('onGameSync', this.onGameSync.bind(this));
                break;
        }
    }
}

module.exports = GameSocket;
