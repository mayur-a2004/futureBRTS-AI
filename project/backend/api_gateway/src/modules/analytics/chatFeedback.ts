import mongoose from 'mongoose';
import Feedback from './feedback.model';
import Session from '../builder/session.model';
import MinervaChatMessage from '../minerva/models/minerva_chat_message.model';

// The ratings of chat answers, and the admin's review list of the 👎 ones (the "failure inbox").
// A 👎 that the admin confirms becomes a new question in the chat evaluation, so the same mistake
// is caught before every release.

export class FeedbackError extends Error {
    constructor(public status: number, public code: string, message: string) { super(message); }
}

const clean = (s: any, max: number) => String(s ?? '').replace(/\|\|SUGGESTIONS_JSON\|\|[\s\S]*$/, '').trim().slice(0, max);
const isId = (v: any) => typeof v === 'string' && mongoose.Types.ObjectId.isValid(v) && /^[0-9a-f]{24}$/i.test(v);

/** The rated answer and the question before it, read from the person's own stored conversation. */
const findTurn = async (surface: 'builder' | 'minerva', userId: string, messageId: string, sessionId?: string) => {
    if (surface === 'builder') {
        if (!isId(sessionId)) throw new FeedbackError(400, 'VALIDATION_FAILED', 'sessionId is required.');
        const session: any = await Session.findOne({ _id: sessionId, userId }).select('messages').lean();
        if (!session) throw new FeedbackError(404, 'NOT_FOUND', 'Chat not found.');
        const msgs: any[] = session.messages || [];
        const idx = msgs.findIndex(m => m.id === messageId || String(m._id) === messageId);
        if (idx < 0 || msgs[idx].role !== 'assistant') throw new FeedbackError(404, 'NOT_FOUND', 'Answer not found in this chat.');
        const q = [...msgs.slice(0, idx)].reverse().find(m => m.role === 'user');
        return { sessionId, question: clean(q?.content, 4000), answer: clean(msgs[idx].content, 8000) };
    }
    if (!isId(messageId)) throw new FeedbackError(400, 'VALIDATION_FAILED', 'messageId is not valid.');
    const msg: any = await MinervaChatMessage.findOne({ _id: messageId, userId }).lean();
    if (!msg || msg.role !== 'minerva') throw new FeedbackError(404, 'NOT_FOUND', 'Answer not found.');
    const q: any = await MinervaChatMessage.findOne({
        userId, role: { $in: ['user', 'student'] }, chat_session_id: msg.chat_session_id, createdAt: { $lte: msg.createdAt },
    }).sort({ createdAt: -1 }).lean();
    return { sessionId: msg.chat_session_id ? String(msg.chat_session_id) : undefined, question: clean(q?.content, 4000), answer: clean(msg.content, 8000) };
};

export const chatFeedback = {
    /** A person rates one of their own answers; a new rating replaces the old one. */
    record: async (surface: 'builder' | 'minerva', userId: string, messageId: string, body: any) => {
        const type = body?.type;
        if (type !== 'up' && type !== 'down') throw new FeedbackError(400, 'VALIDATION_FAILED', 'type must be up or down.');
        if (!messageId || String(messageId).length > 100) throw new FeedbackError(400, 'VALIDATION_FAILED', 'messageId is required.');
        if (body?.reason !== undefined && (typeof body.reason !== 'string' || body.reason.length > 500)) {
            throw new FeedbackError(400, 'VALIDATION_FAILED', 'reason: text, 500 characters at most.');
        }
        const turn = await findTurn(surface, userId, String(messageId), body?.sessionId);
        const row = await Feedback.findOneAndUpdate(
            { userId, messageId: String(messageId) },
            {
                $set: {
                    type, surface, sessionId: turn.sessionId, question: turn.question, answer: turn.answer,
                    reason: typeof body?.reason === 'string' ? body.reason.trim() : undefined, timestamp: new Date(),
                },
                // a new 👎 waits for review; changing to 👍 does not erase a review already done
                $setOnInsert: { status: 'NEW' },
            },
            { upsert: true, new: true },
        );
        return { id: String(row!._id), type: row!.type };
    },

    /** The admin's list: newest first, 👎 by default. */
    list: async (q: any) => {
        const type = q?.type === 'up' ? 'up' : 'down';
        const filter: any = { type };
        if (['NEW', 'REVIEWED', 'ADDED_TO_EVAL'].includes(q?.status)) filter.status = q.status;
        if (['builder', 'minerva'].includes(q?.surface)) filter.surface = q.surface;
        const limit = Math.min(Math.max(parseInt(q?.limit, 10) || 50, 1), 200);
        const [rows, counts] = await Promise.all([
            Feedback.find(filter).sort({ timestamp: -1 }).limit(limit).lean(),
            Feedback.aggregate([{ $group: { _id: { type: '$type', status: '$status' }, n: { $sum: 1 } } }]),
        ]);
        const summary = { up: 0, down: 0, downNew: 0, downReviewed: 0, downAddedToEval: 0 };
        for (const c of counts as any[]) {
            if (c._id.type === 'up') summary.up += c.n;
            if (c._id.type === 'down') {
                summary.down += c.n;
                if (c._id.status === 'REVIEWED') summary.downReviewed += c.n;
                else if (c._id.status === 'ADDED_TO_EVAL') summary.downAddedToEval += c.n;
                else summary.downNew += c.n;
            }
        }
        return {
            summary,
            items: rows.map((r: any) => ({
                id: String(r._id), type: r.type, surface: r.surface || '', question: r.question || '', answer: r.answer || '',
                reason: r.reason || '', status: r.status || 'NEW', reviewNote: r.reviewNote || '', at: r.timestamp, reviewedAt: r.reviewedAt || null,
            })),
        };
    },

    /** The admin marks a rating as reviewed (or added to the evaluation), with a note. */
    review: async (id: string, adminId: string, body: any) => {
        if (!isId(id)) throw new FeedbackError(400, 'VALIDATION_FAILED', 'id is not valid.');
        if (!['REVIEWED', 'ADDED_TO_EVAL', 'NEW'].includes(body?.status)) throw new FeedbackError(400, 'VALIDATION_FAILED', 'status must be NEW, REVIEWED or ADDED_TO_EVAL.');
        if (body?.note !== undefined && (typeof body.note !== 'string' || body.note.length > 1000)) throw new FeedbackError(400, 'VALIDATION_FAILED', 'note: text, 1000 characters at most.');
        const row = await Feedback.findByIdAndUpdate(id, {
            $set: { status: body.status, reviewNote: typeof body.note === 'string' ? body.note.trim() : '', reviewedBy: adminId, reviewedAt: new Date() },
        }, { new: true });
        if (!row) throw new FeedbackError(404, 'NOT_FOUND', 'Rating not found.');
        return { id: String(row._id), status: row.status };
    },

    /** The 👎 answers marked ADDED_TO_EVAL, as lines for tests/chat-eval (the checks are written by a person). */
    evalCandidates: async () => {
        const rows: any[] = await Feedback.find({ type: 'down', status: 'ADDED_TO_EVAL' }).sort({ timestamp: 1 }).limit(500).lean();
        return rows.filter(r => r.question).map(r => ({ surface: r.surface || 'builder', q: r.question, wrongAnswer: (r.answer || '').slice(0, 1500), note: r.reviewNote || r.reason || '' }));
    },
};

/** One answer shape for the feedback routes. */
export const sendFeedbackError = (res: any, err: any) => {
    if (err instanceof FeedbackError) return res.status(err.status).json({ success: false, error: err.code, message: err.message }); // safe-error: typed user-facing error
    const ref = Math.random().toString(36).slice(2, 10);
    console.error(`[chat feedback] failed (ref ${ref}):`, err?.message || err);
    return res.status(500).json({ success: false, error: 'SERVER_ERROR', message: `Something went wrong (ref ${ref})` });
};
