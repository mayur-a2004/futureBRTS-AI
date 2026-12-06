/**
 * Settings Service Implementation - MongoDB + Redis
 * Implements the SettingsServiceDependencies interface from @future-os/shared
 */

import { SettingModel as MongooseSettingModel, type ISetting, type SettingsCategory, type ISettingValue } from './models/settings.model';
import { getRedis, type Redis } from './redis';
import { logger } from '@future-os/shared/logger';
import {
  SettingsService,
  type SettingsServiceDependencies,
  type SettingModel,
  type RedisClient,
  type SettingDocument,
  type SettingsCategory,
  SETTING_DEFINITIONS
} from '@future-os/shared/settings';

// Mongoose model adapter
class MongooseSettingModelAdapter implements SettingModel {
  async findOne(query: any): Promise<SettingDocument | null> {
    const result = await MongooseSettingModel.findOne(query).lean();
    return result as SettingDocument | null;
  }

  async find(query: any): Promise<SettingDocument[]> {
    const results = await MongooseSettingModel.find(query).lean();
    return results as SettingDocument[];
  }

  async findOneAndUpdate(query: any, update: any, options: any): Promise<SettingDocument | null> {
    const result = await MongooseSettingModel.findOneAndUpdate(query, update, options).lean();
    return result as SettingDocument | null;
  }
}

// Redis client adapter
class RedisClientAdapter implements RedisClient {
  private redis: Redis;

  constructor(redis: Redis) {
    this.redis = redis;
  }

  async get(key: string): Promise<string | null> {
    return this.redis.get(key);
  }

  async setex(key: string, ttl: number, value: string): Promise<'OK'> {
    return this.redis.setex(key, ttl, value);
  }

  async del(key: string): Promise<number> {
    return this.redis.del(key);
  }
}

// Create dependencies
const settingModel = new MongooseSettingModelAdapter();
const redisClient = new RedisClientAdapter(getRedis());

const deps: SettingsServiceDependencies = {
  settingModel,
  redis: redisClient,
};

// Create and export the service
export const settingsService = SettingsService.create(deps);

// Export types and definitions
export type { SettingModel, RedisClient, SettingsServiceDependencies } from '@future-os/shared/settings';
export { SETTING_DEFINITIONS, type SettingsCategory, type SettingDefinition } from '@future-os/shared/settings';
export { SettingsService, getAIProviderKeys, getPaymentKeys, getAuthKeys, getIntegrationKeys } from '@future-os/shared/settings';

// Explicit re-exports for proper module resolution
export { getAIProviderKeys } from '@future-os/shared/settings';
export { getPaymentKeys } from '@future-os/shared/settings';
export { getAuthKeys } from '@future-os/shared/settings';
export { getIntegrationKeys } from '@future-os/shared/settings';