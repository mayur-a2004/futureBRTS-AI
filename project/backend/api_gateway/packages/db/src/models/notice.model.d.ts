import mongoose, { Document } from 'mongoose';
/**
 * Notice Sync Model
 * Stores notices synced from ERP for BRTS display
 */
export interface INoticeSync extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    noticeId: string;
    erpSchoolId: string;
    title: string;
    content: string;
    summary?: string;
    category: 'ANNOUNCEMENT' | 'HOLIDAY' | 'EXAM' | 'EVENT' | 'URGENT' | 'ACADEMIC' | 'ADMIN' | 'SPORTS' | 'CULTURAL';
    priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
    targetAudience: 'ALL' | 'STUDENTS' | 'TEACHERS' | 'PARENTS' | 'STAFF' | 'CLASS' | 'SECTION';
    targetClasses: string[];
    targetSections: string[];
    publishedAt: Date;
    expiresAt?: Date;
    attachments: Array<{
        name: string;
        url: string;
        type: string;
        size: number;
    }>;
    authorId?: string;
    authorName?: string;
    status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED' | 'EXPIRED';
    isPinned: boolean;
    viewCount: number;
    tags: string[];
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export declare const NoticeSync: mongoose.Model<INoticeSync, {}, {}, {}, mongoose.Document<unknown, {}, INoticeSync, {}, {}> & INoticeSync & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>;
export default NoticeSync;
//# sourceMappingURL=notice.model.d.ts.map