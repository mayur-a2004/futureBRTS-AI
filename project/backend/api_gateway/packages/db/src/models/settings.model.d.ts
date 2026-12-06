import mongoose, { Document } from 'mongoose';
export type SettingsCategory = 'ai' | 'payments' | 'auth' | 'storage' | 'email' | 'monitoring' | 'integrations' | 'feature-flags' | 'general';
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
export declare const SettingModel: mongoose.Model<ISettingDocument, {}, {}, {}, mongoose.Document<unknown, {}, ISettingDocument, {}, {}> & ISettingDocument & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>;
export default SettingModel;
//# sourceMappingURL=settings.model.d.ts.map