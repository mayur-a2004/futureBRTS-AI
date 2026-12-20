import mongoose, { Schema, Document } from 'mongoose';
import axios from 'axios';
import { getDynamicConfig } from '../../shared/utils/dynamicConfig';
import * as crypto from 'crypto';
import { postSignedToErp } from './erp_sso.service';
import { v4 as uuidv4 } from 'uuid';

/**
 * ERP Outbox Service (B-6)
 * Sends results, links, and usage to ERP with signature, retries, and idempotency
 * Implements: Results / links / usage sender with outbox, signature, retries
 */

// Event types for outbox
export type OutboxEventType = 'LINK' | 'RESULT' | 'USAGE';

export interface IOutboxEvent extends Document {
    eventType: OutboxEventType;
    payload: any; // The payload to send
    idempotencyKey: string; // Unique key for deduplication
    signature: string; // HMAC signature
    timestamp: number; // Unix timestamp
    status: 'PENDING' | 'SENT' | 'FAILED' | 'RETRYING';
    attempts: number;
    lastAttemptAt?: Date;
    nextRetryAt?: Date;
    error?: string;
    response?: any;
    createdAt: Date;
    updatedAt: Date;
}

const OutboxEventSchema = new Schema({
    eventType: { type: String, enum: ['LINK', 'RESULT', 'USAGE'], required: true, index: true },
    payload: { type: Schema.Types.Mixed, required: true },
    idempotencyKey: { type: String, required: true, unique: true, index: true },
    signature: { type: String, required: true },
    timestamp: { type: Number, required: true },
    status: { type: String, enum: ['PENDING', 'SENT', 'FAILED', 'RETRYING'], default: 'PENDING', index: true },
    attempts: { type: Number, default: 0 },
    lastAttemptAt: { type: Date },
    nextRetryAt: { type: Date, index: true },
    error: { type: String },
    response: { type: Schema.Types.Mixed }
}, { timestamps: true });

OutboxEventSchema.index({ status: 1, nextRetryAt: 1 });
OutboxEventSchema.index({ eventType: 1, createdAt: -1 });

export const OutboxEventModel = mongoose.model<IOutboxEvent>('OutboxEvent', OutboxEventSchema);

// Result kinds (from contract 10.2)
export type ResultKind =
    | 'HOMEWORK_AI_CHECK'
    | 'PRACTICE_EXAM'
    | 'QUIZ_SUMMARY'
    | 'MASTERY_SUMMARY'
    | 'STUDY_TIME'
    | 'AI_ROADMAP_PROGRESS'
    | 'DATA_DELETED'
    | 'CLASS_TEST'
    | 'NOTE_SHARED';

export interface ResultItem {
    idempotencyKey: string;
    schemaVersion: 1;
    kind: ResultKind;
    permanentBrtsId: string;
    schoolId: string;
    occurredAt: string;
    data: any;
}

export interface LinkPayload {
    permanentBrtsId: string;
    state: 'LINKED' | 'UNLINKED';
    at: string;
    brtsAccountRef: string;
}

export interface UsagePayload {
    month: string; // YYYY-MM
    brtsDbSizeMb: number;
    schools: Array<{
        schoolId: string;
        activeLinkedUsers: {
            STUDENT: number;
            TEACHER: number;
            STAFF: number;
            PARENT: number;
        };
        aiActions: number;
        providerTokens?: any;
    }>;
}

class ERPOutboxService {
    private ERP_BASE_URL: string;
    private ERP_CLIENT_ID: string;
    private ERP_CLIENT_SECRET: string;
    private ERP_RESULTS_SECRET: string;
    private isProcessing: boolean = false;
    private processingInterval?: NodeJS.Timeout;

    constructor() {
        this.ERP_BASE_URL = process.env.ERP_BASE_URL || 'http://localhost:8080';
        // The same two names as the SSO flow reads them (ERP_SSO_CLIENT_* first, ERP_CLIENT_* as
        // the older alias). Reading only ERP_CLIENT_* here meant a server that was set up with the
        // SSO names sent the results back to the ERP with an empty client id.
        this.ERP_CLIENT_ID = process.env.ERP_SSO_CLIENT_ID || process.env.ERP_CLIENT_ID || '';
        this.ERP_CLIENT_SECRET = process.env.ERP_SSO_CLIENT_SECRET || process.env.ERP_CLIENT_SECRET || '';
        this.ERP_RESULTS_SECRET = process.env.ERP_RESULTS_SECRET || '';
    }

    /**
     * Sign payload with ERP_RESULTS_SECRET
     */
    private signPayload(payload: any): string {
        const str = JSON.stringify(payload);
        return crypto.createHmac('sha256', this.ERP_RESULTS_SECRET).update(str).digest('hex');
    }

    /**
     * Get current timestamp in seconds
     */
    private getTimestamp(): number {
        return Math.floor(Date.now() / 1000);
    }

    /**
     * Calculate next retry time with exponential backoff
     * Retry schedule: 1 min, 5 min, 30 min, 2 h, 6 h, then daily for 3 days
     */
    private getNextRetryTime(attempt: number): Date {
        const now = Date.now();
        const delays = [
            1 * 60 * 1000,      // 1 min
            5 * 60 * 1000,      // 5 min
            30 * 60 * 1000,     // 30 min
            2 * 60 * 60 * 1000, // 2 hours
            6 * 60 * 60 * 1000, // 6 hours
            24 * 60 * 60 * 1000, // 1 day
            24 * 60 * 60 * 1000, // 1 day
            24 * 60 * 60 * 1000  // 1 day
        ];
        const delay = delays[Math.min(attempt, delays.length - 1)];
        return new Date(now + delay);
    }

    /**
     * Queue a link event
     */
    async queueLink(payload: LinkPayload): Promise<void> {
        const idempotencyKey = `link_${payload.permanentBrtsId}_${payload.state}_${payload.at}`;
        const timestamp = this.getTimestamp();
        const signature = this.signPayload({ ...payload, timestamp });

        await OutboxEventModel.create({
            eventType: 'LINK',
            payload,
            idempotencyKey,
            signature,
            timestamp,
            status: 'PENDING',
            attempts: 0,
            nextRetryAt: new Date()
        });
    }

    /**
     * Queue result items (batch up to 100)
     */
    async queueResults(items: ResultItem[]): Promise<void> {
        if (!items.length) return;

        // Process in batches of 100
        for (let i = 0; i < items.length; i += 100) {
            const batch = items.slice(i, i + 100);
            const payload = { items: batch };
            const idempotencyKey = `results_${batch.map(b => b.idempotencyKey).join('_')}_${Date.now()}`;
            const timestamp = this.getTimestamp();
            const signature = this.signPayload({ ...payload, timestamp });

            await OutboxEventModel.create({
                eventType: 'RESULT',
                payload,
                idempotencyKey,
                signature,
                timestamp,
                status: 'PENDING',
                attempts: 0,
                nextRetryAt: new Date()
            });
        }
    }

    /**
     * Queue usage report
     */
    async queueUsage(payload: UsagePayload): Promise<void> {
        const idempotencyKey = `usage_${payload.month}_${Date.now()}`;
        const timestamp = this.getTimestamp();
        const signature = this.signPayload({ ...payload, timestamp });

        await OutboxEventModel.create({
            eventType: 'USAGE',
            payload,
            idempotencyKey,
            signature,
            timestamp,
            status: 'PENDING',
            attempts: 0,
            nextRetryAt: new Date()
        });
    }

    /**
     * Send a single outbox event
     */
    private async sendEvent(event: IOutboxEvent): Promise<boolean> {
        // Sent exactly like every other signed call to the ERP (contract §10 "Common"): Basic client auth
        // + X-FB-Timestamp / X-FB-Signature over "<timestamp>.<raw body>", signed at sending time.
        // (Before: X-BRTS-* headers the ERP does not read, a different signed text and /api/v1 twice in
        // the URL, so the ERP refused every result.)
        const path = event.eventType === 'LINK' ? '/integrations/brts/links'
            : event.eventType === 'RESULT' ? '/integrations/brts/results'
            : event.eventType === 'USAGE' ? '/integrations/brts/usage' : '';
        if (!path) throw new Error('Unknown event type: ' + event.eventType);
        let status = 0;
        let data: any = null;
        let errorMsg = '';
        try {
            const r: any = await postSignedToErp(path, event.payload, event.idempotencyKey);
            status = r.status; data = r.data;
            if (r.sent) {
                event.status = 'SENT';
                event.response = r.data;
                await event.save();
                return true;
            }
            errorMsg = String(r.data?.error || r.data?.message || r.reason || status);
        } catch (error: any) {
            errorMsg = error.message;
        }
        // 501 (not configured), 429, 5xx and network errors: try again later; other 4xx: the ERP refused it
        if (status >= 400 && status < 500 && status !== 429 && status !== 501) {
            event.status = 'FAILED';
            event.error = 'Refused by the ERP (' + status + '): ' + errorMsg;
            event.response = data;
            await event.save();
            return false;
        }
        event.attempts += 1;
        event.lastAttemptAt = new Date();
        event.error = errorMsg;
        event.nextRetryAt = this.getNextRetryTime(event.attempts);
        event.status = event.attempts >= 8 ? 'FAILED' : 'RETRYING';
        await event.save();
        return false;
    }

    /**
     * Process pending outbox events
     */
    async processOutbox(): Promise<void> {
        if (this.isProcessing) return;
        this.isProcessing = true;

        try {
            const now = new Date();
            const events = await OutboxEventModel.find({
                status: { $in: ['PENDING', 'RETRYING'] },
                nextRetryAt: { $lte: now }
            })
            .sort({ createdAt: 1 })
            .limit(50)
            .lean();

            for (const event of events) {
                await this.sendEvent(event as any);
                // Small delay between sends
                await new Promise(r => setTimeout(r, 100));
            }
        } catch (error: any) {
            console.error('[ERPOutbox] Process error:', error.message);
        } finally {
            this.isProcessing = false;
        }
    }

    /**
     * Start the outbox processor (call on server startup)
     */
    startProcessor(intervalMs: number = 60000): void {
        if (this.processingInterval) {
            clearInterval(this.processingInterval);
        }
        this.processingInterval = setInterval(() => this.processOutbox(), intervalMs);
        console.log('[ERPOutbox] Processor started');
    }

    /**
     * Stop the outbox processor
     */
    stopProcessor(): void {
        if (this.processingInterval) {
            clearInterval(this.processingInterval);
            this.processingInterval = undefined;
        }
    }

    /**
     * Get outbox stats for monitoring
     */
    async getStats(): Promise<any> {
        const [pending, sent, failed, retrying] = await Promise.all([
            OutboxEventModel.countDocuments({ status: 'PENDING' }),
            OutboxEventModel.countDocuments({ status: 'SENT' }),
            OutboxEventModel.countDocuments({ status: 'FAILED' }),
            OutboxEventModel.countDocuments({ status: 'RETRYING' })
        ]);

        const oldestPending = await OutboxEventModel.findOne({ status: { $in: ['PENDING', 'RETRYING'] } })
            .sort({ createdAt: 1 })
            .select('createdAt nextRetryAt');

        return { pending, sent, failed, retrying, oldestPending };
    }

    /**
     * Retry failed events manually
     */
    async retryFailed(limit: number = 100): Promise<number> {
        const events = await OutboxEventModel.find({ status: 'FAILED' })
            .sort({ createdAt: 1 })
            .limit(limit);

        let retried = 0;
        for (const event of events) {
            event.status = 'PENDING';
            event.nextRetryAt = new Date();
            event.attempts = 0;
            await event.save();
            retried++;
        }
        return retried;
    }
}

// Singleton instance
export const erpOutboxService = new ERPOutboxService();