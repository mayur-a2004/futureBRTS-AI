import mongoose, { Schema } from 'mongoose';

/** One lead search of one person. It and its leads are deleted 30 days after it was made (TTL). */
const LeadSearchSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    category: { type: String, default: '' },
    words: { type: String, default: '' },
    place: { type: String, required: true },
    areaName: { type: String, default: '' },
    options: { web: { type: Boolean, default: false }, newSites: { type: Boolean, default: false }, limit: { type: Number, default: 100 } },
    status: { type: String, enum: ['QUEUED', 'RUNNING', 'DONE', 'FAILED'], default: 'QUEUED', index: true },
    progress: { type: String, default: '' },
    error: { type: String, default: '' },
    counts: {
        found: { type: Number, default: 0 },
        withPhone: { type: Number, default: 0 },
        withEmail: { type: Number, default: 0 },
        withWebsite: { type: Number, default: 0 },
        sitesRead: { type: Number, default: 0 },
    },
    sourcesUsed: [{ name: String, ok: Boolean, note: String }],
    expiresAt: { type: Date, required: true },
}, { timestamps: true, collection: 'lead_searches' });
LeadSearchSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const FoundSchema = new Schema({ value: String, source: String, checked: { type: String, default: '' } }, { _id: false });

const LeadSchema = new Schema({
    searchId: { type: Schema.Types.ObjectId, ref: 'LeadSearch', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, default: '' },
    category: { type: String, default: '' },
    address: { type: String, default: '' },
    lat: Number,
    lon: Number,
    phones: [FoundSchema],
    emails: [FoundSchema],
    website: { value: { type: String, default: '' }, source: { type: String, default: '' }, alive: { type: Boolean, default: null } },
    socials: [FoundSchema],
    sources: [{ type: String }],
    confidence: { type: Number, default: 0 },   // how many independent sources back this lead
    expiresAt: { type: Date, required: true },
}, { timestamps: true, collection: 'lead_records' });
LeadSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const LeadSearch: mongoose.Model<any> = mongoose.models.LeadSearch || mongoose.model('LeadSearch', LeadSearchSchema);
export const Lead: mongoose.Model<any> = mongoose.models.Lead || mongoose.model('Lead', LeadSchema);
