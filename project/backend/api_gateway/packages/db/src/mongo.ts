import mongoose from 'mongoose';
import { logger } from '@future-os/shared/logger';

// MongoDB Models (for flexible, nested data)
import './models/user.model';
import './models/chat.model';
import './models/workspace.model';
import './models/education.model';
import './models/erp.model';
import './models/analytics.model';
import './models/curriculum.model';
import './models/notice.model';
import './models/calendar.model';
import './models/timetable.model';
import './models/deep-link.model';
import './models/bulk-provision.model';
import './models/audit-export.model';

const globalForMongoose = globalThis as unknown as {
  mongoose: typeof mongoose | undefined;
  conn: mongoose.Connection | undefined;
};

export async function connectMongo(): Promise<void> {
  if (globalForMongoose.conn?.readyState === 1) {
    logger.info('MongoDB already connected');
    return;
  }

  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/future-os';

  try {
    mongoose.set('strictQuery', true);

    const conn = await mongoose.connect(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
      family: 4, // IPv4
    });

    globalForMongoose.mongoose = mongoose;
    globalForMongoose.conn = conn.connection;

    logger.info(`📦 MongoDB connected: ${conn.connection.host}:${conn.connection.port}/${conn.connection.name}`);

    // Connection event handlers
    conn.connection.on('error', (err) => {
      logger.error({ err }, 'MongoDB connection error');
    });

    conn.connection.on('disconnected', () => {
      logger.warn('MongoDB disconnected');
    });

    conn.connection.on('reconnected', () => {
      logger.info('MongoDB reconnected');
    });

  } catch (error) {
    logger.error({ error }, 'Failed to connect to MongoDB');
    throw error;
  }
}

export async function disconnectMongo(): Promise<void> {
  if (globalForMongoose.mongoose) {
    await globalForMongoose.mongoose.disconnect();
    globalForMongoose.conn = undefined;
    logger.info('MongoDB disconnected');
  }
}

// Health check
export async function checkMongoConnection(): Promise<boolean> {
  try {
    if (!globalForMongoose.conn || globalForMongoose.conn.readyState !== 1) {
      return false;
    }
    await mongoose.connection.db?.admin().ping();
    return true;
  } catch {
    return false;
  }
}

// Transaction helper
export async function withMongoTransaction<T>(
  fn: (session: mongoose.ClientSession) => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const result = await fn(session);
    await session.commitTransaction();
    return result;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }
}

// Pagination helper
export function getMongoPagination(
  cursor?: string,
  limit: number = 50
): { skip: number; limit: number; cursor?: { _id: mongoose.Types.ObjectId } } {
  const take = Math.min(limit, 100);
  if (cursor) {
    return {
      skip: 0,
      limit: take,
      cursor: { _id: new mongoose.Types.ObjectId(cursor) }
    };
  }
  return { skip: 0, limit: take };
}

// Build search query
export function buildMongoSearchQuery(
  search?: string,
  fields: string[] = []
): Record<string, unknown> {
  if (!search || !search.trim() || fields.length === 0) {
    return {};
  }

  const searchTerm = search.trim();
  const escapedTerm = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  return {
    $or: fields.map(field => ({
      [field]: { $regex: escapedTerm, $options: 'i' },
    })),
  };
}

// Soft delete middleware
export function softDeletePlugin(schema: mongoose.Schema) {
  schema.add({ deletedAt: { type: Date, default: null, index: true } });

  schema.pre(/^find/, function() {
    this.where({ deletedAt: null });
  });

  schema.methods.softDelete = async function() {
    this.deletedAt = new Date();
    return this.save();
  };

  schema.statics.findWithDeleted = function() {
    return this.find().where({ deletedAt: { $ne: null } });
  };

  schema.statics.findOnlyDeleted = function() {
    return this.find().where({ deletedAt: { $ne: null } });
  };
}

export { mongoose };
export default mongoose;