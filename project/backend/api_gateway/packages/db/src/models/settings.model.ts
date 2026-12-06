import mongoose, { Document, Schema, Model } from 'mongoose';

export type SettingsCategory =
  | 'ai'
  | 'payments'
  | 'auth'
  | 'storage'
  | 'email'
  | 'monitoring'
  | 'integrations'
  | 'feature-flags'
  | 'general';

export interface ISettingValue {
  value: string;
  encrypted: boolean;
  description?: string;
  updatedAt: Date;
  updatedBy: string;
}

export interface ISettingsGroup {
  [key: string]: ISettingValue;
}

export interface ISetting extends Document {
  category: SettingsCategory;
  group: string;
  settings: ISettingsGroup;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export interface ISettingDocument extends ISetting {
  getDecrypted(key: string): string | undefined;
  setEncrypted(key: string, value: string, userId: string, description?: string): void;
}

const SettingValueSchema = new Schema<ISettingValue>({
  value: { type: String, required: true },
  encrypted: { type: Boolean, default: false },
  description: { type: String },
  updatedAt: { type: Date, default: Date.now },
  updatedBy: { type: String, required: true },
}, { _id: false });

const SettingsSchema = new Schema<ISetting>({
  category: {
    type: String,
    enum: ['ai', 'payments', 'auth', 'storage', 'email', 'monitoring', 'integrations', 'feature-flags', 'general'],
    required: true,
    index: true,
  },
  group: { type: String, required: true, index: true },
  settings: { type: Map, of: SettingValueSchema, default: {} },
  isActive: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
  createdBy: { type: String, required: true },
}, {
  timestamps: true,
});

SettingsSchema.index({ category: 1, group: 1 }, { unique: true });

// Instance methods
SettingsSchema.methods.getDecrypted = function(this: ISettingDocument, key: string): string | undefined {
  const setting = this.settings.get(key);
  if (!setting) return undefined;

  if (setting.encrypted) {
    // Decryption would happen here - using crypto service
    // For now return as-is, actual decryption in service
    return setting.value;
  }
  return setting.value;
};

SettingsSchema.methods.setEncrypted = function(
  this: ISettingDocument,
  key: string,
  value: string,
  userId: string,
  description?: string
): void {
  this.settings.set(key, {
    value,
    encrypted: true,
    description,
    updatedAt: new Date(),
    updatedBy: userId,
  });
};

// Static methods
SettingsSchema.statics.getSettings = async function(category: SettingsCategory, group: string) {
  return this.findOne({ category, group, isActive: true });
};

SettingsSchema.statics.getAllByCategory = async function(category: SettingsCategory) {
  return this.find({ category, isActive: true });
};

SettingsSchema.statics.upsertSetting = async function(
  category: SettingsCategory,
  group: string,
  key: string,
  value: string,
  userId: string,
  encrypted: boolean = true,
  description?: string
) {
  const setting = await this.findOneAndUpdate(
    { category, group },
    {
      $set: {
        [`settings.${key}`]: {
          value,
          encrypted,
          description,
          updatedAt: new Date(),
          updatedBy: userId,
        },
        updatedAt: new Date(),
      },
      $setOnInsert: {
        category,
        group,
        createdBy: userId,
      },
    },
    { upsert: true, new: true, runValidators: true }
  );
  return setting;
};

SettingsSchema.statics.deleteSetting = async function(category: SettingsCategory, group: string, key: string) {
  return this.findOneAndUpdate(
    { category, group },
    { $unset: { [`settings.${key}`]: '' } },
    { new: true }
  );
};

export const SettingModel = mongoose.model<ISetting, Model<ISettingDocument>>('Setting', SettingsSchema);
export default SettingModel;