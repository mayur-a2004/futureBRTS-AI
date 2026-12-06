import { authenticator } from 'otplib';
import QRCode from 'qrcode';
import crypto from 'crypto';
import { logger } from '@future-os/shared/logger';
import { UserModel } from '@future-os/db/mongo';
import { encrypt, decrypt } from '@future-os/shared/encryption';

const APP_NAME = 'Future OS';
const BACKUP_CODE_COUNT = 10;
const BACKUP_CODE_LENGTH = 8;

/**
 * Generate MFA secret and QR code
 */
export async function generateMFASecret(userId: string, email: string): Promise<{
  secret: string;
  qrCodeUrl: string;
  backupCodes: string[];
}> {
  // Generate secret
  const secret = authenticator.generateSecret();

  // Generate backup codes
  const backupCodes = Array.from({ length: BACKUP_CODE_COUNT }, () =>
    crypto.randomBytes(BACKUP_CODE_LENGTH / 2).toString('hex').toUpperCase()
  );

  // Create otpauth URL for QR code
  const otpauth = authenticator.keyuri(email, APP_NAME, secret);

  // Generate QR code
  const qrCodeUrl = await QRCode.toDataURL(otpauth);

  // Store encrypted secret and hashed backup codes
  const encryptedSecret = encrypt(secret);
  const hashedBackupCodes = backupCodes.map(code =>
    crypto.createHash('sha256').update(code).digest('hex')
  );

  await UserModel.findByIdAndUpdate(userId, {
    mfaSecret: encryptedSecret,
    backupCodes: hashedBackupCodes,
  });

  logger.info({ userId }, 'MFA secret generated');

  return { secret, qrCodeUrl, backupCodes };
}

/**
 * Verify MFA token
 */
export async function verifyMFAToken(userId: string, token: string): Promise<boolean> {
  const user = await UserModel.findById(userId).select('mfaSecret backupCodes mfaEnabled').lean();

  if (!user?.mfaSecret) {
    logger.warn({ userId }, 'MFA not enabled for user');
    return false;
  }

  try {
    const secret = decrypt(user.mfaSecret);
    const isValid = authenticator.check(token, secret);

    if (isValid) {
      logger.info({ userId }, 'MFA token verified');
      return true;
    }

    // Check backup codes
    const hashedToken = crypto.createHash('sha256').update(token.toUpperCase()).digest('hex');
    const backupCodeIndex = user.backupCodes?.findIndex(c => c === hashedToken);

    if (backupCodeIndex !== -1 && backupCodeIndex !== undefined) {
      // Remove used backup code
      const updatedCodes = [...(user.backupCodes || [])];
      updatedCodes.splice(backupCodeIndex, 1);

      await UserModel.findByIdAndUpdate(userId, { backupCodes: updatedCodes });

      logger.info({ userId }, 'MFA backup code used');
      return true;
    }

    return false;
  } catch (error) {
    logger.error({ error, userId }, 'MFA verification failed');
    return false;
  }
}

/**
 * Enable MFA for user
 */
export async function enableMFA(userId: string): Promise<{ success: boolean; error?: string }> {
  const user = await UserModel.findById(userId).select('mfaSecret').lean();

  if (user?.mfaSecret) {
    return { success: false, error: 'MFA already enabled' };
  }

  // Secret should already be generated via generateMFASecret
  // This just marks MFA as enabled
  await UserModel.findByIdAndUpdate(userId, { mfaEnabled: true });

  logger.info({ userId }, 'MFA enabled');
  return { success: true };
}

/**
 * Disable MFA for user
 */
export async function disableMFA(userId: string, password: string, mfaToken: string): Promise<{ success: boolean; error?: string }> {
  // Verify password
  const bcrypt = await import('bcryptjs');
  const user = await UserModel.findById(userId).select('passwordHash mfaSecret').lean();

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
  await UserModel.findByIdAndUpdate(userId, {
    mfaEnabled: false,
    mfaSecret: null,
    backupCodes: [],
  });

  logger.info({ userId }, 'MFA disabled');
  return { success: true };
}

/**
 * Generate new backup codes
 */
export async function generateBackupCodes(userId: string): Promise<{ success: boolean; backupCodes?: string[]; error?: string }> {
  const user = await UserModel.findById(userId).select('mfaEnabled mfaSecret').lean();

  if (!user?.mfaEnabled || !user.mfaSecret) {
    return { success: false, error: 'MFA not enabled' };
  }

  // Generate new backup codes
  const backupCodes = Array.from({ length: BACKUP_CODE_COUNT }, () =>
    crypto.randomBytes(BACKUP_CODE_LENGTH / 2).toString('hex').toUpperCase()
  );

  const hashedBackupCodes = backupCodes.map(code =>
    crypto.createHash('sha256').update(code).digest('hex')
  );

  await UserModel.findByIdAndUpdate(userId, { backupCodes: hashedBackupCodes });

  logger.info({ userId }, 'New backup codes generated');
  return { success: true, backupCodes };
}

/**
 * Get MFA status for user
 */
export async function getMFAStatus(userId: string): Promise<{
  enabled: boolean;
  backupCodesRemaining: number;
}> {
  const user = await UserModel.findById(userId).select('mfaEnabled backupCodes').lean();

  return {
    enabled: user?.mfaEnabled || false,
    backupCodesRemaining: user?.backupCodes?.length || 0,
  };
}

/**
 * Verify backup code
 */
export async function verifyBackupCode(userId: string, code: string): Promise<boolean> {
  const user = await UserModel.findById(userId).select('backupCodes').lean();

  if (!user?.backupCodes?.length) return false;

  const hashedCode = crypto.createHash('sha256').update(code.toUpperCase()).digest('hex');
  const index = user.backupCodes.findIndex(c => c === hashedCode);

  if (index === -1) return false;

  // Remove used backup code
  const updatedCodes = [...user.backupCodes];
  updatedCodes.splice(index, 1);

  await UserModel.findByIdAndUpdate(userId, { backupCodes: updatedCodes });

  return true;
}

export default {
  generateMFASecret,
  verifyMFAToken,
  enableMFA,
  disableMFA,
  generateBackupCodes,
  getMFAStatus,
  verifyBackupCode,
};