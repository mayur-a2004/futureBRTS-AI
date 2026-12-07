// Download a chat answer as PDF / Word / Excel. Only the person's own stored answer is exported
// (looked up in their own chat), never text sent by the browser.
import mongoose from 'mongoose';
import { exportAnswer, fileNameFor, ExportError, ExportFormat } from './exportAnswer';
import Session from '../../../modules/builder/session.model';
import MinervaChatMessage from '../../../modules/minerva/models/minerva_chat_message.model';

const FORMATS: ExportFormat[] = ['pdf', 'docx', 'xlsx'];
const isId = (v: any) => typeof v === 'string' && /^[0-9a-f]{24}$/i.test(v) && mongoose.Types.ObjectId.isValid(v);
const userIdOf = (req: any) => String(req.user?.id || req.user?._id || '');

const send = (res: any, out: { buffer: Buffer; mime: string; ext: string }, title: string) => {
    const name = fileNameFor(title, out.ext);
    res.setHeader('Content-Type', out.mime);
    res.setHeader('Content-Disposition', `attachment; filename="${name.replace(/[^\x20-\x7E]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(out.buffer);
};

const fail = (res: any, err: any) => {
    if (err instanceof ExportError) return res.status(err.status).json({ success: false, code: err.code, message: err.message }); // safe-error: typed user-facing error
    const ref = Math.random().toString(36).slice(2, 10);
    console.error(`[export] ref ${ref}`, err);
    return res.status(500).json({ success: false, message: `Something went wrong (ref ${ref})` });
};

const formatOf = (req: any): ExportFormat => {
    const f = String(req.query?.format || req.body?.format || '').toLowerCase() as ExportFormat;
    if (!FORMATS.includes(f)) throw new ExportError(400, 'VALIDATION_FAILED', 'format must be pdf, docx or xlsx.');
    return f;
};

/** GET /api/builder/message/:messageId/export?sessionId=…&format=pdf|docx|xlsx */
export const exportBuilderAnswer = async (req: any, res: any) => {
    try {
        const format = formatOf(req);
        const sessionId = String(req.query?.sessionId || '');
        if (!isId(sessionId)) throw new ExportError(400, 'VALIDATION_FAILED', 'sessionId is required.');
        const session: any = await Session.findOne({ _id: sessionId, userId: userIdOf(req) }).select('title messages').lean();
        if (!session) throw new ExportError(404, 'NOT_FOUND', 'Chat not found.');
        const msg = (session.messages || []).find((m: any) => m.id === req.params.messageId || String(m._id) === req.params.messageId);
        if (!msg || msg.role !== 'assistant') throw new ExportError(404, 'NOT_FOUND', 'Answer not found in this chat.');
        const title = session.title || 'FutureBuilder answer';
        send(res, await exportAnswer(String(msg.content || ''), format, title), title);
    } catch (err) { fail(res, err); }
};

/** GET /api/future-education/chat/message/:messageId/export?format=pdf|docx|xlsx */
export const exportMinervaAnswer = async (req: any, res: any) => {
    try {
        const format = formatOf(req);
        if (!isId(req.params.messageId)) throw new ExportError(400, 'VALIDATION_FAILED', 'messageId is not valid.');
        const msg: any = await MinervaChatMessage.findOne({ _id: req.params.messageId, userId: userIdOf(req) }).lean();
        if (!msg || msg.role !== 'minerva') throw new ExportError(404, 'NOT_FOUND', 'Answer not found.');
        const title = 'Minerva answer';
        send(res, await exportAnswer(String(msg.content || ''), format, title), title);
    } catch (err) { fail(res, err); }
};
