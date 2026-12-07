import crypto from 'crypto';
import { logger } from './logger';

// The one way a route answers a failure.
//   - An error the code threw on purpose (it has a 4xx/5xx `status` and a `code`, e.g. NO_TEXTBOOK,
//     AI_UNAVAILABLE, NOT_FOUND) is answered with its own status, code and message: those
//     messages are written for the user.
//   - Anything else is a 500 "Something went wrong (ref …)". The raw error (which can hold a
//     database message, a path or a key name) goes only to the server log, with the same ref.

export class HttpError extends Error {
    constructor(public status: number, public code: string, message: string) { super(message); this.name = 'HttpError'; }
}

const statusOf = (err: any): number => {
    const s = Number(err?.status ?? err?.statusCode);
    return Number.isInteger(s) && s >= 400 && s <= 599 ? s : 0;
};

/** The body and status for an error (exported for tests and for socket answers). */
export const errorAnswer = (err: any, where = 'request'): { status: number; body: any } => {
    const status = statusOf(err);
    if (status && typeof err?.code === 'string' && /^[A-Z][A-Z0-9_]+$/.test(err.code)) {
        return { status, body: { success: false, code: err.code, message: String(err.message || err.code) } };
    }
    const ref = crypto.randomBytes(4).toString('hex');
    logger.error(`[${where}] ref ${ref}: ${err?.stack || err}`);
    const message = `Something went wrong (ref ${ref})`;
    return { status: 500, body: { success: false, message, error: message } };
};

export const sendError = (res: any, err: any, where = 'request') => {
    const { status, body } = errorAnswer(err, where);
    return res.status(status).json(body);
};
