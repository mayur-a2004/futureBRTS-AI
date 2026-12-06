import mongoose from 'mongoose';
import './models/user.model';
import './models/chat.model';
import './models/workspace.model';
import './models/education.model';
import './models/erp.model';
import './models/analytics.model';
import './models/curriculum.model';
import './models/notice.model';
import './models/calendar.model';
import './models/timetable.model';
import './models/deep-link.model';
import './models/bulk-provision.model';
import './models/audit-export.model';
export declare function connectMongo(): Promise<void>;
export declare function disconnectMongo(): Promise<void>;
export declare function checkMongoConnection(): Promise<boolean>;
export declare function withMongoTransaction<T>(fn: (session: mongoose.ClientSession) => Promise<T>): Promise<T>;
export declare function getMongoPagination(cursor?: string, limit?: number): {
    skip: number;
    limit: number;
    cursor?: {
        _id: mongoose.Types.ObjectId;
    };
};
export declare function buildMongoSearchQuery(search?: string, fields?: string[]): Record<string, unknown>;
export declare function softDeletePlugin(schema: mongoose.Schema): void;
export { mongoose };
export default mongoose;
//# sourceMappingURL=mongo.d.ts.map