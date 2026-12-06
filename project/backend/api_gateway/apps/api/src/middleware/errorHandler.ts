import { Request, Response, NextFunction } from 'express';
import { TRPCError } from '@trpc/server';
import { ZodError } from 'zod';
import { logger } from '@future-os/shared/logger';

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) {
  // Log the error
  logger.error({ err: err, path: req.path, method: req.method }, 'Request error');

  // Handle TRPC errors
  if (err instanceof TRPCError) {
    const statusCode = getStatusCodeFromTRPCError(err);
    return res.status(statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        cause: err.cause,
      },
    });
  }

  // Handle Zod validation errors
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: 'BAD_REQUEST',
        message: 'Validation failed',
        issues: err.issues,
      },
    });
  }

  // Handle MongoDB duplicate key errors
  if (err.name === 'MongoServerError' && (err as any).code === 11000) {
    return res.status(409).json({
      error: {
        code: 'CONFLICT',
        message: 'Duplicate entry',
        field: Object.keys((err as any).keyValue)[0],
      },
    });
  }

  // Handle PostgreSQL unique constraint violations
  if (err.name === 'SequelizeUniqueConstraintError' || err.name === 'PostgresError') {
    return res.status(409).json({
      error: {
        code: 'CONFLICT',
        message: 'Duplicate entry',
      },
    });
  }

  // Default error response
  const statusCode = err.statusCode || 500;
  const message = statusCode === 500 ? 'Internal server error' : err.message;

  return res.status(statusCode).json({
    error: {
      code: 'INTERNAL_ERROR',
      message,
    },
  });
}

function getStatusCodeFromTRPCError(err: TRPCError): number {
  switch (err.code) {
    case 'BAD_REQUEST':
      return 400;
    case 'UNAUTHORIZED':
      return 401;
    case 'FORBIDDEN':
      return 403;
    case 'NOT_FOUND':
      return 404;
    case 'METHOD_NOT_SUPPORTED':
      return 405;
    case 'TIMEOUT':
      return 408;
    case 'CONFLICT':
      return 409;
    case 'PRECONDITION_FAILED':
      return 412;
    case 'PAYLOAD_TOO_LARGE':
      return 413;
    case 'UNPROCESSABLE_CONTENT':
      return 422;
    case 'TOO_MANY_REQUESTS':
      return 429;
    case 'CLIENT_CLOSED_REQUEST':
      return 499;
    case 'INTERNAL_SERVER_ERROR':
      return 500;
    default:
      return 500;
  }
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}