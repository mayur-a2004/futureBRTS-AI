import mongoose, { Document } from 'mongoose';
export interface IDeepLink extends Document {
    _id: mongoose.Types.ObjectId;
    linkId: string;
    token: string;
    parentId: string;
    childId: string;
    erpChildId: string;
    erpSchoolId: string;
    type: string;
    targetParams: Record<string, any>;
    expiresAt: Date;
    maxUses: number;
    usedCount: number;
    isActive: boolean;
    lastUsedAt?: Date;
    lastUsedBy?: string;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export declare const DeepLink: mongoose.Model<{
    type: string;
    erpSchoolId: string;
    expiresAt: NativeDate;
    parentId: string;
    isActive: boolean;
    linkId: string;
    token: string;
    childId: string;
    erpChildId: string;
    targetParams: any;
    maxUses: number;
    usedCount: number;
    lastUsedAt?: NativeDate | null | undefined;
    lastUsedBy?: string | null | undefined;
} & mongoose.DefaultTimestampProps, {}, {}, {}, mongoose.Document<unknown, {}, {
    type: string;
    erpSchoolId: string;
    expiresAt: NativeDate;
    parentId: string;
    isActive: boolean;
    linkId: string;
    token: string;
    childId: string;
    erpChildId: string;
    targetParams: any;
    maxUses: number;
    usedCount: number;
    lastUsedAt?: NativeDate | null | undefined;
    lastUsedBy?: string | null | undefined;
} & mongoose.DefaultTimestampProps, {}, {
    timestamps: true;
}> & {
    type: string;
    erpSchoolId: string;
    expiresAt: NativeDate;
    parentId: string;
    isActive: boolean;
    linkId: string;
    token: string;
    childId: string;
    erpChildId: string;
    targetParams: any;
    maxUses: number;
    usedCount: number;
    lastUsedAt?: NativeDate | null | undefined;
    lastUsedBy?: string | null | undefined;
} & mongoose.DefaultTimestampProps & {
    _id: mongoose.Types.ObjectId;
} & {
    __v: number;
}, mongoose.Schema<any, mongoose.Model<any, any, any, any, any, any>, {}, {}, {}, {}, {
    timestamps: true;
}, {
    type: string;
    erpSchoolId: string;
    expiresAt: NativeDate;
    parentId: string;
    isActive: boolean;
    linkId: string;
    token: string;
    childId: string;
    erpChildId: string;
    targetParams: any;
    maxUses: number;
    usedCount: number;
    lastUsedAt?: NativeDate | null | undefined;
    lastUsedBy?: string | null | undefined;
} & mongoose.DefaultTimestampProps, mongoose.Document<unknown, {}, mongoose.FlatRecord<{
    type: string;
    erpSchoolId: string;
    expiresAt: NativeDate;
    parentId: string;
    isActive: boolean;
    linkId: string;
    token: string;
    childId: string;
    erpChildId: string;
    targetParams: any;
    maxUses: number;
    usedCount: number;
    lastUsedAt?: NativeDate | null | undefined;
    lastUsedBy?: string | null | undefined;
} & mongoose.DefaultTimestampProps>, {}, mongoose.ResolveSchemaOptions<{
    timestamps: true;
}>> & mongoose.FlatRecord<{
    type: string;
    erpSchoolId: string;
    expiresAt: NativeDate;
    parentId: string;
    isActive: boolean;
    linkId: string;
    token: string;
    childId: string;
    erpChildId: string;
    targetParams: any;
    maxUses: number;
    usedCount: number;
    lastUsedAt?: NativeDate | null | undefined;
    lastUsedBy?: string | null | undefined;
} & mongoose.DefaultTimestampProps> & {
    _id: mongoose.Types.ObjectId;
} & {
    __v: number;
}>>;
export default DeepLink;
//# sourceMappingURL=deep-link.model.d.ts.map