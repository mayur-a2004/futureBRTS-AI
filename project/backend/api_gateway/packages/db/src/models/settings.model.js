"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.SettingModel = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const SettingValueSchema = new mongoose_1.Schema({
    value: { type: String, required: true },
    encrypted: { type: Boolean, default: false },
    description: { type: String },
    updatedAt: { type: Date, default: Date.now },
    updatedBy: { type: String, required: true },
}, { _id: false });
const SettingsSchema = new mongoose_1.Schema({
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
SettingsSchema.methods.getDecrypted = function (key) {
    const setting = this.settings.get(key);
    if (!setting)
        return undefined;
    if (setting.encrypted) {
        // Decryption would happen here - using crypto service
        // For now return as-is, actual decryption in service
        return setting.value;
    }
    return setting.value;
};
SettingsSchema.methods.setEncrypted = function (key, value, userId, description) {
    this.settings.set(key, {
        value,
        encrypted: true,
        description,
        updatedAt: new Date(),
        updatedBy: userId,
    });
};
// Static methods
SettingsSchema.statics.getSettings = async function (category, group) {
    return this.findOne({ category, group, isActive: true });
};
SettingsSchema.statics.getAllByCategory = async function (category) {
    return this.find({ category, isActive: true });
};
SettingsSchema.statics.upsertSetting = async function (category, group, key, value, userId, encrypted = true, description) {
    const setting = await this.findOneAndUpdate({ category, group }, {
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
    }, { upsert: true, new: true, runValidators: true });
    return setting;
};
SettingsSchema.statics.deleteSetting = async function (category, group, key) {
    return this.findOneAndUpdate({ category, group }, { $unset: { [`settings.${key}`]: '' } }, { new: true });
};
exports.SettingModel = mongoose_1.default.model('Setting', SettingsSchema);
exports.default = exports.SettingModel;
//# sourceMappingURL=settings.model.js.map