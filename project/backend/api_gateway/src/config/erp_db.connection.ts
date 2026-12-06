// 🏫 DISABLED (P0-3): Secondary ERP Database Connection REMOVED for Phase 0.
// ERP integration will use API-only (OAuth + /me/* + events), NOT direct database access.
// This file is kept for reference; all exports return null / throw.
import mongoose, { Connection } from 'mongoose';

let erpConnection: Connection | null = null;

export const connectErpDB = (): Connection => {
    throw new Error('[P0-3] Direct ERP database access disabled. Use API-only integration.');
};

export const getErpConnection = (): Connection => {
    throw new Error('[P0-3] Direct ERP database access disabled. Use API-only integration.');
};
