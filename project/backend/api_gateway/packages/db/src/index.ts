export { connectMongo, disconnectMongo, checkMongoConnection, withMongoTransaction } from './mongo';
export { mongoose } from './mongo';

export {
  getRedis,
  getRedisSub,
  connectRedis,
  disconnectRedis,
  checkRedisConnection,
  setCache,
  getCache,
  deleteCache,
  deleteCachePattern,
  checkRateLimit,
  setSession,
  getSession,
  updateSession,
  deleteSession,
  publish,
  subscribe,
  CHANNELS,
  acquireLock,
  releaseLock,
  QUEUE_NAMES,
} from './redis';

// Models (Mongoose)
export { SettingModel, type ISetting, type ISettingDocument, type SettingsCategory, type ISettingValue } from './models/settings.model';
export { UserModel } from './models/user.model';
export { ChatSessionModel, ChatMessageModel, ChatArtifactModel } from './models/chat.model';
export { WorkspaceModel } from './models/workspace.model';
export { EducationModel } from './models/education.model';
export { ERPModel } from './models/erp.model';
export { AnalyticsModel } from './models/analytics.model';
export { NoticeModel } from './models/notice.model';
export { DeepLinkModel } from './models/deep-link.model';
export { BulkProvisionModel } from './models/bulk-provision.model';
export { AuditExportModel } from './models/audit-export.model';
export { CurriculumModel } from './models/curriculum.model';
export { CalendarModel } from './models/calendar.model';
export { TimetableModel } from './models/timetable.model';

// Settings Service
export { settingsService, getAIProviderKeys, getPaymentKeys, getAuthKeys, getIntegrationKeys, type SettingDefinition, type SettingsCategory } from './settings';

// Re-export Redis
export { Redis } from 'ioredis';