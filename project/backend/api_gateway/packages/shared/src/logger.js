"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.logger = void 0;
exports.createContextLogger = createContextLogger;
exports.generateTraceId = generateTraceId;
exports.generateSpanId = generateSpanId;
exports.logInfo = logInfo;
exports.logError = logError;
exports.logWarn = logWarn;
exports.logDebug = logDebug;
exports.logPerformance = logPerformance;
exports.logBusinessEvent = logBusinessEvent;
exports.logSecurityEvent = logSecurityEvent;
exports.logAudit = logAudit;
const winston_1 = __importDefault(require("winston"));
const uuid_1 = require("uuid");
function sanitizeRecursive(obj) {
    const sanitized = {};
    for (const [key, value] of Object.entries(obj)) {
        if (value instanceof Error) {
            sanitized[key] = { message: value.message, stack: value.stack, name: value.name };
        }
        else if (value && typeof value === 'object' && !Array.isArray(value)) {
            sanitized[key] = sanitizeRecursive(value);
        }
        else {
            sanitized[key] = value;
        }
    }
    return sanitized;
}
const logFormat = winston_1.default.format.combine(winston_1.default.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }), winston_1.default.format.errors({ stack: true }), winston_1.default.format.json(), winston_1.default.format.printf(({ timestamp, level, message, ...meta }) => {
    const traceId = meta.traceId || 'N/A';
    const spanId = meta.spanId || 'N/A';
    const userId = meta.userId || 'anonymous';
    const metaStr = Object.keys(meta).length > 0 ? JSON.stringify(meta, (key, value) => {
        if (key === 'traceId' || key === 'spanId' || key === 'userId')
            return undefined;
        if (value instanceof Error)
            return { message: value.message, stack: value.stack, name: value.name };
        if (value && typeof value === 'object' && !Array.isArray(value))
            return sanitizeRecursive(value);
        return value;
    }) : '';
    return `${timestamp} [${level.toUpperCase()}] [trace:${traceId}] [span:${spanId}] [user:${userId}] ${message} ${metaStr}`;
}));
exports.logger = winston_1.default.createLogger({
    level: process.env.LOG_LEVEL || 'info',
    format: winston_1.default.format.combine(winston_1.default.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }), winston_1.default.format.errors({ stack: true }), winston_1.default.format.json(), winston_1.default.format.printf(({ timestamp, level, message, ...meta }) => {
        const traceId = meta.traceId || 'N/A';
        const spanId = meta.spanId || 'N/A';
        const userId = meta.userId || 'anonymous';
        const metaStr = Object.keys(meta).length > 0 ? JSON.stringify(meta, (key, value) => {
            if (key === 'traceId' || key === 'spanId' || key === 'userId')
                return undefined;
            if (value instanceof Error)
                return { message: value.message, stack: value.stack, name: value.name };
            if (value && typeof value === 'object' && !Array.isArray(value))
                return sanitizeRecursive(value);
            return value;
        }) : '';
        return `${timestamp} [${level.toUpperCase()}] [trace:${traceId}] [span:${spanId}] [user:${userId}] ${message} ${metaStr}`;
    })),
    defaultMeta: { service: 'future-os' },
    transports: [
        new winston_1.default.transports.Console({
            format: winston_1.default.format.combine(winston_1.default.format.colorize(), winston_1.default.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }), winston_1.default.format.errors({ stack: true }), winston_1.default.format.json(), winston_1.default.format.printf(({ timestamp, level, message, ...meta }) => {
                const traceId = meta.traceId || 'N/A';
                const spanId = meta.spanId || 'N/A';
                const userId = meta.userId || 'anonymous';
                const metaStr = Object.keys(meta).length > 0 ? JSON.stringify(meta, (key, value) => {
                    if (key === 'traceId' || key === 'spanId' || key === 'userId')
                        return undefined;
                    if (value instanceof Error)
                        return { message: value.message, stack: value.stack, name: value.name };
                    if (value && typeof value === 'object' && !Array.isArray(value))
                        return sanitizeRecursive(value);
                    return value;
                }) : '';
                return `${timestamp} [${level.toUpperCase()}] [trace:${traceId}] [span:${spanId}] [user:${userId}] ${message} ${metaStr}`;
            })),
        }),
        new winston_1.default.transports.File({
            filename: 'logs/error.log',
            level: 'error',
            maxsize: 5242880,
            maxFiles: 5,
        }),
        new winston_1.default.transports.File({
            filename: 'logs/combined.log',
            maxsize: 5242880,
            maxFiles: 5,
        }),
    ],
});
function createContextLogger(context) {
    return exports.logger.child(context);
}
function generateTraceId() {
    return (0, uuid_1.v4)();
}
function generateSpanId() {
    return (0, uuid_1.v4)().substring(0, 8);
}
function logInfo(message, meta) {
    exports.logger.info(message, meta);
}
function logError(message, error, meta) {
    const errorMeta = error instanceof Error
        ? { errorMessage: error.message, errorStack: error.stack, errorName: error.name }
        : { error: String(error) };
    exports.logger.error(message, { ...errorMeta, ...meta });
}
function logWarn(message, meta) {
    exports.logger.warn(message, meta);
}
function logDebug(message, meta) {
    exports.logger.debug(message, meta);
}
function logPerformance(operation, durationMs, meta) {
    exports.logger.info(`Performance: ${operation}`, {
        operation,
        durationMs,
        ...meta
    });
}
function logBusinessEvent(event, userId, meta) {
    exports.logger.info(`BusinessEvent: ${event}`, {
        event,
        userId,
        ...meta
    });
}
function logSecurityEvent(event, userId, meta) {
    exports.logger.warn(`SecurityEvent: ${event}`, {
        event,
        userId: userId || 'anonymous',
        severity: 'security',
        ...meta
    });
}
function logAudit(action, userId, resource, resourceId, meta) {
    exports.logger.info(`Audit: ${action}`, {
        action,
        userId,
        resource,
        resourceId,
        audit: true,
        ...meta
    });
}
//# sourceMappingURL=logger.js.map