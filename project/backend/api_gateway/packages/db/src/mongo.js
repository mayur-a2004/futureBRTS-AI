"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.mongoose = void 0;
exports.connectMongo = connectMongo;
exports.disconnectMongo = disconnectMongo;
exports.checkMongoConnection = checkMongoConnection;
exports.withMongoTransaction = withMongoTransaction;
exports.getMongoPagination = getMongoPagination;
exports.buildMongoSearchQuery = buildMongoSearchQuery;
exports.softDeletePlugin = softDeletePlugin;
const mongoose_1 = __importDefault(require("mongoose"));
exports.mongoose = mongoose_1.default;
const logger_1 = require("@future-os/shared/logger");
// MongoDB Models (for flexible, nested data)
require("./models/user.model");
require("./models/chat.model");
require("./models/workspace.model");
require("./models/education.model");
require("./models/erp.model");
require("./models/analytics.model");
require("./models/curriculum.model");
require("./models/notice.model");
require("./models/calendar.model");
require("./models/timetable.model");
require("./models/deep-link.model");
require("./models/bulk-provision.model");
require("./models/audit-export.model");
const globalForMongoose = globalThis;
async function connectMongo() {
    if (globalForMongoose.conn?.readyState === 1) {
        logger_1.logger.info('MongoDB already connected');
        return;
    }
    const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/future-os';
    try {
        mongoose_1.default.set('strictQuery', true);
        const conn = await mongoose_1.default.connect(uri, {
            maxPoolSize: 10,
            serverSelectionTimeoutMS: 5000,
            socketTimeoutMS: 45000,
            family: 4, // IPv4
        });
        globalForMongoose.mongoose = mongoose_1.default;
        globalForMongoose.conn = conn.connection;
        logger_1.logger.info(`📦 MongoDB connected: ${conn.connection.host}:${conn.connection.port}/${conn.connection.name}`);
        // Connection event handlers
        conn.connection.on('error', (err) => {
            logger_1.logger.error({ err }, 'MongoDB connection error');
        });
        conn.connection.on('disconnected', () => {
            logger_1.logger.warn('MongoDB disconnected');
        });
        conn.connection.on('reconnected', () => {
            logger_1.logger.info('MongoDB reconnected');
        });
    }
    catch (error) {
        logger_1.logger.error({ error }, 'Failed to connect to MongoDB');
        throw error;
    }
}
async function disconnectMongo() {
    if (globalForMongoose.mongoose) {
        await globalForMongoose.mongoose.disconnect();
        globalForMongoose.conn = undefined;
        logger_1.logger.info('MongoDB disconnected');
    }
}
// Health check
async function checkMongoConnection() {
    try {
        if (!globalForMongoose.conn || globalForMongoose.conn.readyState !== 1) {
            return false;
        }
        await mongoose_1.default.connection.db?.admin().ping();
        return true;
    }
    catch {
        return false;
    }
}
// Transaction helper
async function withMongoTransaction(fn) {
    const session = await mongoose_1.default.startSession();
    session.startTransaction();
    try {
        const result = await fn(session);
        await session.commitTransaction();
        return result;
    }
    catch (error) {
        await session.abortTransaction();
        throw error;
    }
    finally {
        await session.endSession();
    }
}
// Pagination helper
function getMongoPagination(cursor, limit = 50) {
    const take = Math.min(limit, 100);
    if (cursor) {
        return {
            skip: 0,
            limit: take,
            cursor: { _id: new mongoose_1.default.Types.ObjectId(cursor) }
        };
    }
    return { skip: 0, limit: take };
}
// Build search query
function buildMongoSearchQuery(search, fields = []) {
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
function softDeletePlugin(schema) {
    schema.add({ deletedAt: { type: Date, default: null, index: true } });
    schema.pre(/^find/, function () {
        this.where({ deletedAt: null });
    });
    schema.methods.softDelete = async function () {
        this.deletedAt = new Date();
        return this.save();
    };
    schema.statics.findWithDeleted = function () {
        return this.find().where({ deletedAt: { $ne: null } });
    };
    schema.statics.findOnlyDeleted = function () {
        return this.find().where({ deletedAt: { $ne: null } });
    };
}
exports.default = mongoose_1.default;
//# sourceMappingURL=mongo.js.map