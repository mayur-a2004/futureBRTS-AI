import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import User from '../auth/user.model';
import Session from '../builder/session.model';
import SystemSettings from './settings.model';
import { getAiProvidersStatus, getActiveAiProvider, isAiSwitchedOn, getNvidiaModels, getGroqModels } from '../../shared/utils/dynamicConfig';
import { aiProviderOrder } from '../../shared/utils/aiKeys';
import { mongoPoolSettings } from '../../config/db';
import { ramCacheSettings } from '../../shared/middleware/fast_cache.middleware';

/** The folder where the uploaded files are kept (the same one the server serves). */
export const uploadsDir = () => path.resolve(__dirname, '../../../../uploads');

// ── THE REAL NUMBERS OF THE PLATFORM ──────────────────────────────────────────
// The admin screens used to show numbers that were written in the page ("248.4 MB",
// "Intent Score: 94%"). Every number here is measured: the files on the disk are
// counted, the rows in the database are counted, and the settings that the engine
// writes are read. When a number cannot be measured it stays empty and the screen
// shows "—"; nothing is invented.

/** The size of a folder in bytes (recursively). 0 when the folder is not there. */
export const folderSize = (folder: string): number => {
    let total = 0;
    let entries: fs.Dirent[] = [];
    try { entries = fs.readdirSync(folder, { withFileTypes: true }); } catch { return 0; }
    for (const e of entries) {
        const full = path.join(folder, e.name);
        try {
            if (e.isDirectory()) total += folderSize(full);
            else if (e.isFile()) total += fs.statSync(full).size;
        } catch { /* a file that vanished while counting is not counted */ }
    }
    return total;
};

const mb = (bytes: number) => Math.round((bytes / (1024 * 1024)) * 10) / 10;

/** The size of the database and of the uploads folder, measured on the disk. */
export const storageSizes = async (uploadsDir: string) => {
    const uploadsBytes = folderSize(uploadsDir);
    let dbBytes = 0;
    try {
        const db: any = mongoose.connection?.db;
        if (db && typeof db.stats === 'function') {
            const stats = await db.stats();
            if (stats && typeof stats.size === 'number') dbBytes = stats.size;
        }
    } catch { /* the connection may not be up yet */ }
    return {
        databaseSizeMb: dbBytes ? mb(dbBytes) : null,
        uploadsSizeMb: uploadsBytes ? mb(uploadsBytes) : null,
    };
};

/** The configuration that is really running: the cache and the database pool. */
export const runtimeSettings = () => ({
    cache: { ...ramCacheSettings },
    database: { ...mongoPoolSettings },
});

/**
 * What the running server can be measured on right now: how long it has been up,
 * how much memory it takes, and how many database connections are in use.
 * Everything here is read from the live process, nothing is written in the page.
 */
export const liveRuntime = () => {
    const mem = process.memoryUsage();
    let connectionsInUse: number | null = null;
    let connectionsAvailable: number | null = null;
    try {
        const db: any = mongoose.connection?.db;
        const pool: any = db && typeof db.getServerStatus === 'function' ? db.getServerStatus() : null;
        if (pool && pool.connections) {
            connectionsInUse = Number(pool.connections.current ?? pool.connections.inUse ?? 0) || 0;
            connectionsAvailable = Number(pool.connections.available ?? 0) || 0;
        }
    } catch { /* the server status may not be readable */ }
    return {
        uptimeSeconds: Math.round(process.uptime()),
        memoryUsedMb: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
        connectionsInUse,
        connectionsAvailable,
    };
};

/** How many people exist, and how many of them the platform can reach. */
export const audienceCount = async (): Promise<number> => User.countDocuments();

/**
 * The model and the intent score of the last chat, read from what the engine
 * actually wrote into the session. Nothing is guessed.
 */
export const lastChatFacts = async () => {
    const session: any = await Session.findOne({}).sort({ updatedAt: -1 }).lean();
    if (!session) return { intentScore: null as number | null, model: '' };
    const scoreRaw = session.intentScore ?? session.metadata?.intentScore ?? session.analytics?.intentScore;
    const score = Number(scoreRaw);
    const model = String(session.model ?? session.metadata?.model ?? session.aiModel ?? '');
    return {
        intentScore: Number.isFinite(score) ? Math.round(score) : null,
        model,
    };
};

/** The AI engine that is really in use (from the same status as the AI calls), and its models. */
export const enginePool = async () => {
    const status = await getAiProvidersStatus();
    const usable = new Set(status.filter((s) => s.usable).map((s) => s.provider));
    const order = (await isAiSwitchedOn()) ? aiProviderOrder(String(await getActiveAiProvider() || '')).filter((p) => usable.has(p)) : [];
    const models: string[] = [];
    if (order.includes('NVIDIA')) models.push(...(await getNvidiaModels('chat')));
    if (order.includes('GROQ')) models.push(...(await getGroqModels()));
    return { models, active: order[0] || '', modelCount: models.length };
};
