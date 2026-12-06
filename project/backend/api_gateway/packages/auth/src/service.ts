import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { UserModel, SessionModel } from '@future-os/db/mongo';
import { logger } from '@future-os/shared/logger';
import {
  generateTokenPair,
  verifyRefreshToken,
  encryptToken,
  decryptToken,
  rotateRefreshToken,
  createImpersonationToken,
} from './jwt';
import {
  verifyMFAToken,
  enableMFA,
  disableMFA,
  generateBackupCodes,
  generateMFASecret,
  getMFAStatus,
} from './mfa';
import { setAuthCookies, clearAuthCookies } from './cookies';
import { detectPersona, updateUserPersona } from './persona';
import { encrypt, decrypt } from '@future-os/shared/encryption';

const SALT_ROUNDS = 12;

export interface RegisterResult {
  success: boolean;
  user?: any;
  accessToken?: string;
  refreshToken?: string;
  error?: string;
}

export interface LoginResult {
  success: boolean;
  user?: any;
  accessToken?: string;
  refreshToken?: string;
  error?: string;
  requiresMFA?: boolean;
}

/**
 * Register new user
 */
export async function registerUser(data: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  age?: number;
  language?: string;
  role?: string;
  inviteCode?: string;
}): Promise<RegisterResult> {
  try {
    // Check if user exists
    const existingUser = await UserModel.findOne({ email: data.email.toLowerCase() }).lean();

    if (existingUser) {
      return { success: false, error: 'Email already registered' };
    }

    // Hash password
    const passwordHash = await bcrypt.hash(data.password, SALT_ROUNDS);

    // Detect initial persona
    const personaData = await detectPersona('temp'); // Will be updated after user creation

    // Create user
    const user = await UserModel.create({
      email: data.email.toLowerCase(),
      passwordHash,
      firstName: data.firstName,
      lastName: data.lastName,
      age: data.age,
      language: data.language || 'EN',
      role: (data.role as any) || 'STUDENT',
      persona: personaData.persona,
      complexity: personaData.complexity,
      language: personaData.language,
      tokenBalance: 1000, // Welcome bonus
      status: 'ACTIVE',
      emailVerified: false,
    });

    // Generate tokens
    const payload = {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      persona: user.persona,
      sessionId: uuidv4(),
    };

    const { accessToken, refreshToken } = generateTokenPair(payload);

    // Store encrypted refresh token
    await UserModel.findByIdAndUpdate(user._id, {
      refreshToken: encryptToken(refreshToken),
      sessionVersion: 1,
    });

    // Create session
    await SessionModel.create({
      userId: user._id,
      deviceInfo: 'Registration',
      ipAddress: '0.0.0.0',
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    // Update persona now that user exists
    await updateUserPersona(user._id.toString(), personaData);

    logger.info({ userId: user._id }, 'User registered');

    return {
      success: true,
      user: sanitizeUser(user),
      accessToken,
      refreshToken,
    };
  } catch (error) {
    logger.error({ error }, 'Registration failed');
    return { success: false, error: 'Registration failed' };
  }
}

/**
 * Login user
 */
export async function loginUser(data: {
  email: string;
  password: string;
  rememberMe?: boolean;
  mfaCode?: string;
}): Promise<LoginResult> {
  try {
    const user = await UserModel.findOne({ email: data.email.toLowerCase() });

    if (!user) {
      return { success: false, error: 'Invalid credentials' };
    }

    if (user.status !== 'ACTIVE') {
      return { success: false, error: 'Account is not active' };
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(data.password, user.passwordHash || '');
    if (!isPasswordValid) {
      return { success: false, error: 'Invalid credentials' };
    }

    // Check MFA if enabled
    if (user.mfaEnabled) {
      if (!data.mfaCode) {
        return { success: false, error: 'MFA required', requiresMFA: true };
      }

      const isMFAValid = await verifyMFAToken(user._id.toString(), data.mfaCode);
      if (!isMFAValid) {
        return { success: false, error: 'Invalid MFA code' };
      }
    }

    // Generate tokens
    const payload = {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      persona: user.persona,
      sessionId: uuidv4(),
    };

    const { accessToken, refreshToken } = generateTokenPair(payload);

    // Store encrypted refresh token
    await UserModel.findByIdAndUpdate(user._id, {
      refreshToken: encryptToken(refreshToken),
      $inc: { sessionVersion: 1 },
      lastActiveAt: new Date(),
      lastLoginAt: new Date(),
    });

    // Create session
    await SessionModel.create({
      userId: user._id,
      deviceInfo: 'Login',
      ipAddress: '0.0.0.0',
      expiresAt: new Date(Date.now() + (data.rememberMe ? 30 : 7) * 24 * 60 * 60 * 1000),
    });

    // Update login streak
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    if (user.lastLoginAt && user.lastLoginAt >= yesterday) {
      await UserModel.findByIdAndUpdate(user._id, { $inc: { loginStreak: 1 } });
    } else {
      await UserModel.findByIdAndUpdate(user._id, { loginStreak: 1 });
    }

    logger.info({ userId: user._id }, 'User logged in');

    return {
      success: true,
      user: sanitizeUser(user),
      accessToken,
      refreshToken,
    };
  } catch (error) {
    logger.error({ error }, 'Login failed');
    return { success: false, error: 'Login failed' };
  }
}

/**
 * Refresh access token
 */
export async function refreshTokens(refreshToken: string): Promise<LoginResult> {
  try {
    const decoded = verifyRefreshToken(refreshToken);
    if (!decoded) {
      return { success: false, error: 'Invalid refresh token' };
    }

    // Check if refresh token matches stored token
    const user = await UserModel.findById(decoded.id).select('refreshToken status mfaEnabled');

    if (!user || user.status !== 'ACTIVE') {
      return { success: false, error: 'User not found or inactive' };
    }

    // Verify stored refresh token
    const storedToken = user.refreshToken ? decryptToken(user.refreshToken) : null;
    if (storedToken !== refreshToken) {
      return { success: false, error: 'Token mismatch' };
    }

    // Rotate tokens
    const rotated = rotateRefreshToken(refreshToken);
    if (!rotated) {
      return { success: false, error: 'Token rotation failed' };
    }

    // Store new refresh token
    await UserModel.findByIdAndUpdate(decoded.id, {
      refreshToken: encryptToken(rotated.refreshToken),
      $inc: { sessionVersion: 1 },
    });

    // Get updated user
    const updatedUser = await UserModel.findById(decoded.id);

    return {
      success: true,
      user: sanitizeUser(updatedUser!),
      accessToken: rotated.accessToken,
      refreshToken: rotated.refreshToken,
    };
  } catch (error) {
    logger.error({ error }, 'Token refresh failed');
    return { success: false, error: 'Token refresh failed' };
  }
}

/**
 * Logout user
 */
export async function logoutUser(userId: string): Promise<void> {
  try {
    // Invalidate refresh token
    await UserModel.findByIdAndUpdate(userId, {
      refreshToken: null,
      $inc: { sessionVersion: 1 },
    });

    // Delete active sessions
    await SessionModel.deleteMany({
      userId,
      expiresAt: { $gt: new Date() },
    });

    logger.info({ userId }, 'User logged out');
  } catch (error) {
    logger.error({ error, userId }, 'Logout failed');
  }
}

/**
 * Request password reset
 */
export async function requestPasswordReset(email: string): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await UserModel.findOne({ email: email.toLowerCase() });

    if (!user) {
      // Don't reveal if email exists
      return { success: true };
    }

    // Generate reset token
    const resetToken = uuidv4();
    const resetTokenExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await UserModel.findByIdAndUpdate(user._id, {
      resetPasswordToken: resetToken,
      resetPasswordExpiry: resetTokenExpiry,
    });

    // TODO: Send email with reset link
    logger.info({ userId: user._id }, 'Password reset requested');

    return { success: true };
  } catch (error) {
    logger.error({ error }, 'Password reset request failed');
    return { success: false, error: 'Failed to process request' };
  }
}

/**
 * Reset password
 */
export async function resetPassword(token: string, password: string): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await UserModel.findOne({
      resetPasswordToken: token,
      resetPasswordExpiry: { $gt: new Date() },
    });

    if (!user) {
      return { success: false, error: 'Invalid or expired reset token' };
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    await UserModel.findByIdAndUpdate(user._id, {
      passwordHash,
      resetPasswordToken: null,
      resetPasswordExpiry: null,
      $inc: { sessionVersion: 1 },
    });

    // Invalidate all sessions
    await SessionModel.deleteMany({ userId: user._id });

    logger.info({ userId: user._id }, 'Password reset');

    return { success: true };
  } catch (error) {
    logger.error({ error }, 'Password reset failed');
    return { success: false, error: 'Failed to reset password' };
  }
}

/**
 * Verify email
 */
export async function verifyEmail(token: string): Promise<{ success: boolean; error?: string }> {
  try {
    // This would verify email verification token
    // For now, return success
    return { success: true };
  } catch (error) {
    return { success: false, error: 'Verification failed' };
  }
}

/**
 * Resend verification email
 */
export async function resendVerificationEmail(userId: string): Promise<{ success: boolean; error?: string }> {
  try {
    // TODO: Send verification email
    return { success: true };
  } catch (error) {
    return { success: false, error: 'Failed to send verification email' };
  }
}

/**
 * Update user profile
 */
export async function updateUserProfile(
  userId: string,
  data: {
    firstName?: string;
    lastName?: string;
    age?: number;
    language?: string;
    persona?: string;
    complexity?: string;
  }
): Promise<any> {
  const user = await UserModel.findByIdAndUpdate(
    userId,
    {
      firstName: data.firstName,
      lastName: data.lastName,
      age: data.age,
      language: data.language,
      persona: data.persona as any,
      complexity: data.complexity as any,
    },
    { new: true }
  ).select(
    'id email firstName lastName age language persona complexity role tokenBalance subscriptionTier'
  );

  return user;
}

/**
 * Sanitize user object for response
 */
function sanitizeUser(user: any): any {
  const { passwordHash, resetPasswordToken, resetPasswordExpiry, mfaSecret, backupCodes, refreshToken, ...sanitized } = user;
  if (sanitized._id) sanitized.id = sanitized._id.toString();
  return sanitized;
}

export default {
  registerUser,
  loginUser,
  refreshTokens,
  logoutUser,
  requestPasswordReset,
  resetPassword,
  verifyEmail,
  resendVerificationEmail,
  updateUserProfile,
};