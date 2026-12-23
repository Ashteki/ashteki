const { mainDb } = require('./db');

class UserService {
    constructor(configService) {
        this.banlist = mainDb(configService).collection('banlist');
    }

    async getBanList() {
        return this.banlist.find({}).toArray();
    }

    async getEntryByIp(ip) {
        return this.banlist.findOne({ ip: ip });
    }

    async addBanlistEntry(entry) {
        let toAdd = {
            username: entry.username,
            userId: entry.userId,
            ip: entry.ip,
            added: new Date()
        };
        await this.banlist.insertOne(toAdd);

        return toAdd;
    }
}

module.exports = UserService;
