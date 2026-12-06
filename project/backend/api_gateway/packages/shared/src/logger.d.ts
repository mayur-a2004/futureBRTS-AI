import winston from 'winston';
export declare const logger: winston.Logger;
export declare function createContextLogger(context: Record<string, unknown>): winston.Logger;
export declare function generateTraceId(): string;
export declare function generateSpanId(): string;
export declare function logInfo(message: string, meta?: Record<string, unknown>): void;
export declare function logError(message: string, error: Error | unknown, meta?: Record<string, unknown>): void;
export declare function logWarn(message: string, meta?: Record<string, unknown>): void;
export declare function logDebug(message: string, meta?: Record<string, unknown>): void;
export declare function logPerformance(operation: string, durationMs: number, meta?: Record<string, unknown>): void;
export declare function logBusinessEvent(event: string, userId: string, meta?: Record<string, unknown>): void;
export declare function logSecurityEvent(event: string, userId: string | null, meta?: Record<string, unknown>): void;
export declare function logAudit(action: string, userId: string, resource: string, resourceId: string, meta?: Record<string, unknown>): void;
//# sourceMappingURL=logger.d.ts.map