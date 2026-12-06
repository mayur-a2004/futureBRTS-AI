"use strict";
/**
 * Settings Service Implementation - MongoDB + Redis
 * Implements the SettingsServiceDependencies interface from @future-os/shared
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = exports.SETTING_DEFINITIONS = exports.settingsService = void 0;
const settings_model_1 = require("./models/settings.model");
const redis_1 = require("./redis");
const settings_1 = require("@future-os/shared/settings");
// Mongoose model adapter
class MongooseSettingModelAdapter {
    async findOne(query) {
        const result = await settings_model_1.SettingModel.findOne(query).lean();
        return result;
    }
    async find(query) {
        const results = await settings_model_1.SettingModel.find(query).lean();
        return results;
    }
    async findOneAndUpdate(query, update, options) {
        const result = await settings_model_1.SettingModel.findOneAndUpdate(query, update, options).lean();
        return result;
    }
}
// Redis client adapter
class RedisClientAdapter {
    redis;
    constructor(redis) {
        this.redis = redis;
    }
    async get(key) {
        return this.redis.get(key);
    }
    async setex(key, ttl, value) {
        return this.redis.setex(key, ttl, value);
    }
    async del(key) {
        return this.redis.del(key);
    }
}
// Create dependencies
const settingModel = new MongooseSettingModelAdapter();
const redisClient = new RedisClientAdapter((0, redis_1.getRedis)());
const deps = {
    settingModel,
    redis: redisClient,
};
// Create and export the service
exports.settingsService = settings_1.SettingsService.create(deps);
var settings_2 = require("@future-os/shared/settings");
Object.defineProperty(exports, "SETTING_DEFINITIONS", { enumerable: true, get: function () { return settings_2.SETTING_DEFINITIONS; } });
var settings_3 = require("@future-os/shared/settings");
Object.defineProperty(exports, "default", { enumerable: true, get: function () { return settings_3.settingsService; } });
//# sourceMappingURL=settings.js.map