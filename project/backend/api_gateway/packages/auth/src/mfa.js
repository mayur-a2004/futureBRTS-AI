"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateMFASecret = generateMFASecret;
exports.verifyMFAToken = verifyMFAToken;
exports.enableMFA = enableMFA;
exports.disableMFA = disableMFA;
exports.generateBackupCodes = generateBackupCodes;
exports.getMFAStatus = getMFAStatus;
exports.verifyBackupCode = verifyBackupCode;
const otplib_1 = require("otplib");
const qrcode_1 = __importDefault(require("qrcode"));
const crypto_1 = __importDefault(require("crypto"));
const logger_1 = require("@future-os/shared/logger");
const postgres_1 = require("@future-os/db/postgres");
const encryption_1 = require("@future-os/shared/encryption");
const APP_NAME = 'Future OS';
const BACKUP_CODE_COUNT = 10;
const BACKUP_CODE_LENGTH = 8;
/**
 * Generate MFA secret and QR code
 */
async function generateMFASecret(userId, email) {
    // Generate secret
    const secret = otplib_1.authenticator.generateSecret();
    // Generate backup codes
    const backupCodes = Array.from({ length: BACKUP_CODE_COUNT }, () => crypto_1.default.randomBytes(BACKUP_CODE_LENGTH / 2).toString('hex').toUpperCase());
    // Create otpauth URL for QR code
    const otpauth = otplib_1.authenticator.keyuri(email, APP_NAME, secret);
    // Generate QR code
    const qrCodeUrl = await qrcode_1.default.toDataURL(otpauth);
    // Store encrypted secret and hashed backup codes
    const encryptedSecret = (0, encryption_1.encrypt)(secret);
    const hashedBackupCodes = backupCodes.map(code => crypto_1.default.createHash('sha256').update(code).digest('hex'));
    await postgres_1.prisma.user.update({
        where: { id: userId },
        data: {
            mfaSecret: encryptedSecret,
            backupCodes: hashedBackupCodes,
        },
    });
    logger_1.logger.info({ userId }, 'MFA secret generated');
    return { secret, qrCodeUrl, backupCodes };
}
/**
 * Verify MFA token
 */
async function verifyMFAToken(userId, token) {
    const user = await postgres_1.prisma.user.findUnique({
        where: { id: userId },
        select: { mfaSecret: true, backupCodes: true },
    });
    if (!user?.mfaSecret) {
        logger_1.logger.warn({ userId }, 'MFA not enabled for user');
        return false;
    }
    try {
        const secret = (0, encryption_1.decrypt)(user.mfaSecret);
        const isValid = otplib_1.authenticator.check(token, secret);
        if (isValid) {
            logger_1.logger.info({ userId }, 'MFA token verified');
            return true;
        }
        // Check backup codes
        const hashedToken = crypto_1.default.createHash('sha256').update(token.toUpperCase()).digest('hex');
        const backupCodeIndex = user.backupCodes.findIndex(c => c === hashedToken);
        if (backupCodeIndex !== -1) {
            // Remove used backup code
            const updatedCodes = [...user.backupCodes];
            updatedCodes.splice(backupCodeIndex, 1);
            await postgres_1.prisma.user.update({
                where: { id: userId },
                data: { backupCodes: updatedCodes },
            });
            logger_1.logger.info({ userId }, 'MFA backup code used');
            return true;
        }
        return false;
    }
    catch (error) {
        logger_1.logger.error({ error, userId }, 'MFA verification failed');
        return false;
    }
}
/**
 * Enable MFA for user
 */
async function enableMFA(userId) {
    const user = await postgres_1.prisma.user.findUnique({
        where: { id: userId },
        select: { mfaSecret: true },
    });
    if (user?.mfaSecret) {
        return { success: false, error: 'MFA already enabled' };
    }
    // Secret should already be generated via generateMFASecret
    // This just marks MFA as enabled
    await postgres_1.prisma.user.update({
        where: { id: userId },
        data: { mfaEnabled: true },
    });
    logger_1.logger.info({ userId }, 'MFA enabled');
    return { success: true };
}
/**
 * Disable MFA for user
 */
async function disableMFA(userId, password, mfaToken) {
    // Verify password
    const bcrypt = await import('bcryptjs');
    const user = await postgres_1.prisma.user.findUnique({
        where: { id: userId },
        select: { passwordHash: true, mfaSecret: true },
    });
    if (!user?.passwordHash) {
        return { success: false, error: 'User not found' };
    }
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
        return { success: false, error: 'Invalid password' };
    }
    // Verify MFA token
    const isMFAValid = await verifyMFAToken(userId, mfaToken);
    if (!isMFAValid) {
        return { success: false, error: 'Invalid MFA token' };
    }
    // Disable MFA
    await postgres_1.prisma.user.update({
        where: { id: userId },
        data: {
            mfaEnabled: false,
            mfaSecret: null,
            backupCodes: [],
        },
    });
    logger_1.logger.info({ userId }, 'MFA disabled');
    return { success: true };
}
/**
 * Generate new backup codes
 */
async function generateBackupCodes(userId) {
    const user = await postgres_1.prisma.user.findUnique({
        where: { id: userId },
        select: { mfaEnabled: true, mfaSecret: true },
    });
    if (!user?.mfaEnabled || !user.mfaSecret) {
        return { success: false, error: 'MFA not enabled' };
    }
    // Generate new backup codes
    const backupCodes = Array.from({ length: BACKUP_CODE_COUNT }, () => crypto_1.default.randomBytes(BACKUP_CODE_LENGTH / 2).toString('hex').toUpperCase());
    const hashedBackupCodes = backupCodes.map(code => crypto_1.default.createHash('sha256').update(code).digest('hex'));
    await postgres_1.prisma.user.update({
        where: { id: userId },
        data: { backupCodes: hashedBackupCodes },
    });
    logger_1.logger.info({ userId }, 'New backup codes generated');
    return { success: true, backupCodes };
}
/**
 * Get MFA status for user
 */
async function getMFAStatus(userId) {
    const user = await postgres_1.prisma.user.findUnique({
        where: { id: userId },
        select: { mfaEnabled: true, backupCodes: true },
    });
    return {
        enabled: user?.mfaEnabled || false,
        backupCodesRemaining: user?.backupCodes?.length || 0,
    };
}
/**
 * Verify backup code
 */
async function verifyBackupCode(userId, code) {
    const user = await postgres_1.prisma.user.findUnique({
        where: { id: userId },
        select: { backupCodes: true },
    });
    if (!user?.backupCodes?.length)
        return false;
    const hashedCode = crypto_1.default.createHash('sha256').update(code.toUpperCase()).digest('hex');
    const index = user.backupCodes.findIndex(c => c === hashedCode);
    if (index === -1)
        return false;
    // Remove used backup code
    const updatedCodes = [...user.backupCodes];
    updatedCodes.splice(index, 1);
    await postgres_1.prisma.user.update({
        where: { id: userId },
        data: { backupCodes: updatedCodes },
    });
    return true;
}
exports.default = {
    generateMFASecret,
    verifyMFAToken,
    enableMFA,
    disableMFA,
    generateBackupCodes,
    getMFAStatus,
    verifyBackupCode,
};
//# sourceMappingURL=mfa.js.map