import mongoose, { Document } from 'mongoose';
export interface IAnalyticsEvent extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    userId?: mongoose.Types.ObjectId;
    eventName: string;
    properties?: Record<string, unknown>;
    sessionId?: string;
    workspaceId?: mongoose.Types.ObjectId;
    projectId?: mongoose.Types.ObjectId;
    createdAt: Date;
}
export interface IFunnel extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    userId: mongoose.Types.ObjectId;
    name: string;
    steps: Array<{
        eventName: string;
        properties?: Record<string, unknown>;
        order: number;
    }>;
    windowMinutes: number;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export interface ICustomDashboard extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    userId: mongoose.Types.ObjectId;
    name: string;
    description?: string;
    layout: Array<{
        widgetId: string;
        x: number;
        y: number;
        w: number;
        h: number;
    }>;
    widgets: Array<{
        id: string;
        type: 'LINE_CHART' | 'BAR_CHART' | 'PIE_CHART' | 'METRIC' | 'TABLE' | 'FUNNEL' | 'RETENTION' | 'HEATMAP';
        title: string;
        query: Record<string, unknown>;
        visualization?: Record<string, unknown>;
    }>;
    isPublic: boolean;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export declare const AnalyticsEvent: mongoose.Model<IAnalyticsEvent, {}, {}, {}, mongoose.Document<unknown, {}, IAnalyticsEvent, {}, mongoose.DefaultSchemaOptions> & IAnalyticsEvent & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<IAnalyticsEvent, mongoose.Model<IAnalyticsEvent, any, any, any, mongoose.Document<unknown, any, IAnalyticsEvent, any, {}> & IAnalyticsEvent & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IAnalyticsEvent, mongoose.Document<unknown, {}, mongoose.FlatRecord<IAnalyticsEvent>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IAnalyticsEvent> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
export declare const Funnel: mongoose.Model<IFunnel, {}, {}, {}, mongoose.Document<unknown, {}, IFunnel, {}, mongoose.DefaultSchemaOptions> & IFunnel & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<IFunnel, mongoose.Model<IFunnel, any, any, any, mongoose.Document<unknown, any, IFunnel, any, {}> & IFunnel & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IFunnel, mongoose.Document<unknown, {}, mongoose.FlatRecord<IFunnel>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IFunnel> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
export declare const CustomDashboard: mongoose.Model<ICustomDashboard, {}, {}, {}, mongoose.Document<unknown, {}, ICustomDashboard, {}, mongoose.DefaultSchemaOptions> & ICustomDashboard & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<ICustomDashboard, mongoose.Model<ICustomDashboard, any, any, any, mongoose.Document<unknown, any, ICustomDashboard, any, {}> & ICustomDashboard & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, ICustomDashboard, mongoose.Document<unknown, {}, mongoose.FlatRecord<ICustomDashboard>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<ICustomDashboard> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
declare const _default: {
    AnalyticsEvent: mongoose.Model<IAnalyticsEvent, {}, {}, {}, mongoose.Document<unknown, {}, IAnalyticsEvent, {}, mongoose.DefaultSchemaOptions> & IAnalyticsEvent & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<IAnalyticsEvent, mongoose.Model<IAnalyticsEvent, any, any, any, mongoose.Document<unknown, any, IAnalyticsEvent, any, {}> & IAnalyticsEvent & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IAnalyticsEvent, mongoose.Document<unknown, {}, mongoose.FlatRecord<IAnalyticsEvent>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IAnalyticsEvent> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
    Funnel: mongoose.Model<IFunnel, {}, {}, {}, mongoose.Document<unknown, {}, IFunnel, {}, mongoose.DefaultSchemaOptions> & IFunnel & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<IFunnel, mongoose.Model<IFunnel, any, any, any, mongoose.Document<unknown, any, IFunnel, any, {}> & IFunnel & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IFunnel, mongoose.Document<unknown, {}, mongoose.FlatRecord<IFunnel>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IFunnel> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
    CustomDashboard: mongoose.Model<ICustomDashboard, {}, {}, {}, mongoose.Document<unknown, {}, ICustomDashboard, {}, mongoose.DefaultSchemaOptions> & ICustomDashboard & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<ICustomDashboard, mongoose.Model<ICustomDashboard, any, any, any, mongoose.Document<unknown, any, ICustomDashboard, any, {}> & ICustomDashboard & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, ICustomDashboard, mongoose.Document<unknown, {}, mongoose.FlatRecord<ICustomDashboard>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<ICustomDashboard> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
};
export default _default;
//# sourceMappingURL=analytics.model.d.ts.map