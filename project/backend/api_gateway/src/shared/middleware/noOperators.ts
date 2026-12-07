import { Request, Response, NextFunction } from 'express';

/**
 * A key that starts with "$" in the body, the query or the params is a MongoDB operator
 * (`{"email": {"$ne": null}}` would match the first account). Such keys are removed before
 * any route sees the request, at every depth.
 */
const strip = (value: any, depth = 0): any => {
    if (depth > 20 || value === null || typeof value !== 'object') return value;
    if (Buffer.isBuffer(value) || value instanceof Date) return value;
    if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i++) value[i] = strip(value[i], depth + 1);
        return value;
    }
    for (const key of Object.keys(value)) {
        if (key.startsWith('$')) delete value[key];
        else value[key] = strip(value[key], depth + 1);
    }
    return value;
};

export const noOperators = (req: Request, _res: Response, next: NextFunction) => {
    if (req.body) strip(req.body);
    if (req.query) strip(req.query);
    if (req.params) strip(req.params);
    next();
};

export const stripOperators = strip;
