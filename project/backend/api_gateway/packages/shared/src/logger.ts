import winston from 'winston';
import { v4 as uuidv4 } from 'uuid';

function sanitizeRecursive(obj: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value instanceof Error) {
      sanitized[key] = { message: value.message, stack: value.stack, name: value.name };
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      sanitized[key] = sanitizeRecursive(value as Record<string, unknown>);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

const logFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
  winston.format.errors({ stack: true }),
  winston.format.json(),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    const traceId = meta.traceId || 'N/A';
    const spanId = meta.spanId || 'N/A';
    const userId = meta.userId || 'anonymous';

    const metaStr = Object.keys(meta).length > 0 ? JSON.stringify(meta, (key, value) => {
      if (key === 'traceId' || key === 'spanId' || key === 'userId') return undefined;
      if (value instanceof Error) return { message: value.message, stack: value.stack, name: value.name };
      if (value && typeof value === 'object' && !Array.isArray(value)) return sanitizeRecursive(value);
      return value;
    }) : '';

    return `${timestamp} [${level.toUpperCase()}] [trace:${traceId}] [span:${spanId}] [user:${userId}] ${message} ${metaStr}`;
  })
);

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
    winston.format.errors({ stack: true }),
    winston.format.json(),
    winston.format.printf(({ timestamp, level, message, ...meta }) => {
      const traceId = meta.traceId || 'N/A';
      const spanId = meta.spanId || 'N/A';
      const userId = meta.userId || 'anonymous';

      const metaStr = Object.keys(meta).length > 0 ? JSON.stringify(meta, (key, value) => {
        if (key === 'traceId' || key === 'spanId' || key === 'userId') return undefined;
        if (value instanceof Error) return { message: value.message, stack: value.stack, name: value.name };
        if (value && typeof value === 'object' && !Array.isArray(value)) return sanitizeRecursive(value);
        return value;
      }) : '';

      return `${timestamp} [${level.toUpperCase()}] [trace:${traceId}] [span:${spanId}] [user:${userId}] ${message} ${metaStr}`;
    })
  ),
  defaultMeta: { service: 'future-os' },
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
        winston.format.errors({ stack: true }),
        winston.format.json(),
        winston.format.printf(({ timestamp, level, message, ...meta }) => {
          const traceId = meta.traceId || 'N/A';
          const spanId = meta.spanId || 'N/A';
          const userId = meta.userId || 'anonymous';

          const metaStr = Object.keys(meta).length > 0 ? JSON.stringify(meta, (key, value) => {
            if (key === 'traceId' || key === 'spanId' || key === 'userId') return undefined;
            if (value instanceof Error) return { message: value.message, stack: value.stack, name: value.name };
            if (value && typeof value === 'object' && !Array.isArray(value)) return sanitizeRecursive(value);
            return value;
          }) : '';

          return `${timestamp} [${level.toUpperCase()}] [trace:${traceId}] [span:${spanId}] [user:${userId}] ${message} ${metaStr}`;
        })
      ),
    }),
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
      maxsize: 5242880,
      maxFiles: 5,
    }),
    new winston.transports.File({
      filename: 'logs/combined.log',
      maxsize: 5242880,
      maxFiles: 5,
    }),
  ],
});

export function createContextLogger(context: Record<string, unknown>) {
  return logger.child(context);
}

export function generateTraceId(): string {
  return uuidv4();
}

export function generateSpanId(): string {
  return uuidv4().substring(0, 8);
}

export function logInfo(message: string, meta?: Record<string, unknown>) {
  logger.info(message, meta);
}

export function logError(message: string, error: Error | unknown, meta?: Record<string, unknown>) {
  const errorMeta = error instanceof Error
    ? { errorMessage: error.message, errorStack: error.stack, errorName: error.name }
    : { error: String(error) };
  logger.error(message, { ...errorMeta, ...meta });
}

export function logWarn(message: string, meta?: Record<string, unknown>) {
  logger.warn(message, meta);
}

export function logDebug(message: string, meta?: Record<string, unknown>) {
  logger.debug(message, meta);
}

export function logPerformance(operation: string, durationMs: number, meta?: Record<string, unknown>) {
  logger.info(`Performance: ${operation}`, {
    operation,
    durationMs,
    ...meta
  });
}

export function logBusinessEvent(event: string, userId: string, meta?: Record<string, unknown>) {
  logger.info(`BusinessEvent: ${event}`, {
    event,
    userId,
    ...meta
  });
}

export function logSecurityEvent(event: string, userId: string | null, meta?: Record<string, unknown>) {
  logger.warn(`SecurityEvent: ${event}`, {
    event,
    userId: userId || 'anonymous',
    severity: 'security',
    ...meta
  });
}

export function logAudit(action: string, userId: string, resource: string, resourceId: string, meta?: Record<string, unknown>) {
  logger.info(`Audit: ${action}`, {
    action,
    userId,
    resource,
    resourceId,
    audit: true,
    ...meta
  });
}