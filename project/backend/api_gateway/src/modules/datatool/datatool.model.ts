import mongoose, { Schema } from 'mongoose';

/** One uploaded file of one person. The job and its rows are deleted 30 days after upload (TTL). The file itself is never kept. */
const DataJobSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    fileName: { type: String, default: '' },
    sheet: { type: String, default: '' },
    headers: [{ type: String }],
    phoneColumn: { type: String, default: '' },
    emailColumn: { type: String, default: '' },
    status: { type: String, enum: ['QUEUED', 'RUNNING', 'DONE', 'FAILED'], default: 'QUEUED', index: true },
    progress: { type: String, default: '' },
    error: { type: String, default: '' },
    rowsInFile: { type: Number, default: 0 },
    rowLimit: { type: Number, default: 0 },
    counts: {
        rows: { type: Number, default: 0 },
        phoneValid: { type: Number, default: 0 },
        mobile: { type: Number, default: 0 },
        landline: { type: Number, default: 0 },
        international: { type: Number, default: 0 },
        phoneInvalid: { type: Number, default: 0 },
        phoneMissing: { type: Number, default: 0 },
        phoneDuplicate: { type: Number, default: 0 },
        emailOk: { type: Number, default: 0 },
        emailNoMail: { type: Number, default: 0 },
        emailInvalid: { type: Number, default: 0 },
        emailDuplicate: { type: Number, default: 0 },
        inLeads: { type: Number, default: 0 },
    },
    expiresAt: { type: Date, required: true },
}, { timestamps: true, collection: 'data_jobs' });
DataJobSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const DataRowSchema = new Schema({
    jobId: { type: Schema.Types.ObjectId, ref: 'DataJob', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    n: { type: Number, required: true },                 // row number in the sheet (header = 1)
    values: [{ type: Schema.Types.Mixed }],              // the cells of the row, in the order of the job headers
    phone: { type: String, default: '' },
    otherPhones: [{ type: String }],
    phoneStatus: { type: String, enum: ['VALID', 'INVALID', 'DUPLICATE', 'MISSING'], default: 'MISSING' },
    phoneType: { type: String, enum: ['MOBILE', 'LANDLINE', 'INTERNATIONAL', ''], default: '' },
    phoneNote: { type: String, default: '' },
    duplicateOf: { type: Number, default: null },
    email: { type: String, default: '' },
    emailStatus: { type: String, enum: ['OK', 'NO_MAIL_SERVER', 'INVALID', 'DUPLICATE', 'MISSING'], default: 'MISSING' },
    inLeads: { type: String, default: '' },              // name of the matching lead from the person's own Lead Finder results
    expiresAt: { type: Date, required: true },
}, { collection: 'data_rows' });
DataRowSchema.index({ jobId: 1, n: 1 });
DataRowSchema.index({ jobId: 1, phoneStatus: 1, phoneType: 1 });
DataRowSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const DataJob: mongoose.Model<any> = mongoose.models.DataJob || mongoose.model('DataJob', DataJobSchema);
export const DataRow: mongoose.Model<any> = mongoose.models.DataRow || mongoose.model('DataRow', DataRowSchema);
