// 👉 Ye global error handler hai jo saare backend errors ko catch karta hai
// 👉 Isse hum ensure karte hain ki API hamesha JSON hi return kare, HTML nahi

import { Request, Response, NextFunction } from 'express';
import { errorAnswer } from '../utils/sendError';

export const errorHandler = (err: any, req: Request, res: Response, next: NextFunction) => {
    // a known, user-facing error keeps its status and message; anything else is a 500 with a ref
    // (the raw error and stack go only to the server log, never to the browser)
    if (res.headersSent) return next(err);
    // errors made safe to show by express/body-parser (bad JSON, body too large): their own 4xx
    const st = Number(err?.status || err?.statusCode);
    if (err?.expose && st >= 400 && st < 500) {
        return res.status(st).json({ success: false, code: st === 413 ? 'TOO_LARGE' : 'BAD_REQUEST', message: String(err.message || 'Bad request') }); // safe-error: body-parser 4xx (expose=true) text
    }
    const { status, body } = errorAnswer(err, `${req.method} ${req.path}`);
    res.status(status).json(body);
};
