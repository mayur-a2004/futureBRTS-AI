// 👉 Ye file MongoDB database ke saath connection establish karti hai
// 👉 Mongoose library ka use karke hum clustering aur models connect karte hain
// 🛡️ RESILIENT DB LAYER: Auto-reconnect instead of crashing the server
// P0-10: Configurable DB names (main, worker, test)
// P0-19: Test DB names for CI/Phase 0

import mongoose, { Connection } from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

let isConnected = false;
let workerConnected = false;
let mainConnection: Connection | null = null;
let workerConnection: Connection | null = null;

export type DbMode = 'main' | 'worker' | 'test_main' | 'test_worker';

function buildUri(mode: DbMode): string {
    const baseUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017';
    let dbName: string;
    switch (mode) {
        case 'main':
            dbName = process.env.MONGO_DB_NAME || 'futurebilder_tool';
            break;
        case 'worker':
            dbName = process.env.WORKER_DB_NAME || 'futurebilder_worker';
            break;
        case 'test_main':
            dbName = process.env.TEST_API_DB_NAME || 'futurebilder_tool_test';
            break;
        case 'test_worker':
            dbName = process.env.TEST_WORKER_DB_NAME || 'futurebilder_worker_test';
            break;
    }

    try {
        const parsed = new URL(baseUri);
        parsed.pathname = '/' + dbName;
        return parsed.toString();
    } catch {
        const [conn, query] = baseUri.split('?');
        const lastSlash = conn.lastIndexOf('/');
        const prefix = conn.substring(0, lastSlash + 1);
        return `${prefix}${dbName}${query ? '?' + query : ''}`;
    }
}

const mongooseOptions = {
    serverSelectionTimeoutMS: 10000,
    heartbeatFrequencyMS: 30000,
    maxPoolSize: 10,
    retryWrites: true,
};

// The real pool size of the running server, so the admin screen shows the
// configuration that is really in use instead of a number written in the page.
export const mongoPoolSettings = {
    maxPoolSize: mongooseOptions.maxPoolSize,
    serverSelectionTimeoutMS: mongooseOptions.serverSelectionTimeoutMS,
    heartbeatFrequencyMS: mongooseOptions.heartbeatFrequencyMS,
};

function registerConnectionEvents(conn: Connection, mode: DbMode, uri: string) {
    conn.on('connected', () => {
        console.log(`✅ [DB:${mode}] MongoDB Connected: ${dbNameFromUri(uri)}`);
        if (mode === 'main') isConnected = true;
        if (mode === 'worker') workerConnected = true;
    });
    conn.on('disconnected', () => {
        console.warn(`⚠️ [DB:${mode}] MongoDB Disconnected. Retrying...`);
        if (mode === 'main') isConnected = false;
        if (mode === 'worker') workerConnected = false;
    });
    conn.on('error', (err) => {
        console.error(`❌ [DB:${mode}] MongoDB Error:`, err.message);
    });
}

export const connectDB = async (mode: DbMode = 'main'): Promise<Connection> => {
    const uri = buildUri(mode);

    let conn: Connection;
    if (mode === 'main') {
        conn = mongoose.connection;
    } else if (mode === 'worker') {
        conn = mongoose.createConnection();
    } else {
        conn = mongoose.createConnection();
    }

    registerConnectionEvents(conn, mode, uri);

    const tryConnect = async (attempt = 1) => {
        try {
            await conn.openUri(uri, mongooseOptions);
            console.log(`✅ [DB:${mode}] Initial connection successful.`);
        } catch (error: any) {
            const retryDelay = Math.min(5000 * attempt, 60000);
            console.error(`❌ [DB:${mode}] Connection Failed (Attempt ${attempt}): ${error.message}`);
            setTimeout(() => tryConnect(attempt + 1), retryDelay);
        }
    };

    await tryConnect();

    if (mode === 'main') mainConnection = conn;
    if (mode === 'worker') workerConnection = conn;

    return conn;
};

function dbNameFromUri(uri: string): string {
    const parts = uri.split('?')[0].split('/');
    return parts[parts.length - 1] || 'unknown';
}

// P0-19: Connect to test databases
export const connectTestDB = async () => {
    await connectDB('test_main');
    await connectDB('test_worker');
};

// P0-10: Get worker connection (separate from main)
export const getWorkerConnection = (): Connection | null => {
    return workerConnection;
};

export { isConnected, workerConnected };
