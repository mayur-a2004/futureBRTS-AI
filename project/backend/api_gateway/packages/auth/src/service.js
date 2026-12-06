"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerUser = registerUser;
exports.loginUser = loginUser;
exports.refreshTokens = refreshTokens;
exports.logoutUser = logoutUser;
exports.requestPasswordReset = requestPasswordReset;
exports.resetPassword = resetPassword;
exports.verifyEmail = verifyEmail;
exports.resendVerificationEmail = resendVerificationEmail;
exports.updateUserProfile = updateUserProfile;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const uuid_1 = require("uuid");
const postgres_1 = require("@future-os/db/postgres");
const logger_1 = require("@future-os/shared/logger");
const jwt_1 = require("./jwt");
const mfa_1 = require("./mfa");
const persona_1 = require("./persona");
const SALT_ROUNDS = 12;
/**
 * Register new user
 */
async function registerUser(data) {
    try {
        // Check if user exists
        const existingUser = await postgres_1.prisma.user.findUnique({
            where: { email: data.email.toLowerCase() },
        });
        if (existingUser) {
            return { success: false, error: 'Email already registered' };
        }
        // Hash password
        const passwordHash = await bcryptjs_1.default.hash(data.password, SALT_ROUNDS);
        // Detect initial persona
        const personaData = await (0, persona_1.detectPersona)('temp'); // Will be updated after user creation
        // Create user
        const user = await postgres_1.prisma.user.create({
            data: {
                email: data.email.toLowerCase(),
                passwordHash,
                firstName: data.firstName,
                lastName: data.lastName,
                age: data.age,
                language: data.language || 'EN',
                role: data.role || 'STUDENT',
                persona: personaData.persona,
                complexity: personaData.complexity,
                language: personaData.language,
                tokenBalance: 1000, // Welcome bonus
            },
        });
        // Generate tokens
        const payload = {
            id: user.id,
            email: user.email,
            role: user.role,
            persona: user.persona,
            sessionId: (0, uuid_1.v4)(),
        };
        const { accessToken, refreshToken } = (0, jwt_1.generateTokenPair)(payload);
        // Store encrypted refresh token
        await postgres_1.prisma.user.update({
            where: { id: user.id },
            data: {
                refreshToken: (0, jwt_1.encryptToken)(refreshToken),
                sessionVersion: 1,
            },
        });
        // Create session
        await postgres_1.prisma.session.create({
            data: {
                userId: user.id,
                deviceInfo: 'Registration',
                ipAddress: '0.0.0.0',
                expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            },
        });
        // Update persona now that user exists
        await (0, persona_1.updateUserPersona)(user.id, personaData);
        logger_1.logger.info({ userId: user.id }, 'User registered');
        return {
            success: true,
            user: sanitizeUser(user),
            accessToken,
            refreshToken,
        };
    }
    catch (error) {
        logger_1.logger.error({ error }, 'Registration failed');
        return { success: false, error: 'Registration failed' };
    }
}
/**
 * Login user
 */
async function loginUser(data) {
    try {
        const user = await postgres_1.prisma.user.findUnique({
            where: { email: data.email.toLowerCase() },
        });
        if (!user) {
            return { success: false, error: 'Invalid credentials' };
        }
        if (user.status !== 'ACTIVE') {
            return { success: false, error: 'Account is not active' };
        }
        // Verify password
        const isPasswordValid = await bcryptjs_1.default.compare(data.password, user.passwordHash || '');
        if (!isPasswordValid) {
            return { success: false, error: 'Invalid credentials' };
        }
        // Check MFA if enabled
        if (user.mfaEnabled) {
            if (!data.mfaCode) {
                return { success: false, error: 'MFA required', requiresMFA: true };
            }
            const isMFAValid = await (0, mfa_1.verifyMFAToken)(user.id, data.mfaCode);
            if (!isMFAValid) {
                return { success: false, error: 'Invalid MFA code' };
            }
        }
        // Generate tokens
        const payload = {
            id: user.id,
            email: user.email,
            role: user.role,
            persona: user.persona,
            sessionId: (0, uuid_1.v4)(),
        };
        const { accessToken, refreshToken } = (0, jwt_1.generateTokenPair)(payload);
        // Store encrypted refresh token
        await postgres_1.prisma.user.update({
            where: { id: user.id },
            data: {
                refreshToken: (0, jwt_1.encryptToken)(refreshToken),
                sessionVersion: { increment: 1 },
                lastActiveAt: new Date(),
                lastLoginAt: new Date(),
            },
        });
        // Create session
        await postgres_1.prisma.session.create({
            data: {
                userId: user.id,
                deviceInfo: 'Login',
                ipAddress: '0.0.0.0',
                expiresAt: new Date(Date.now() + (data.rememberMe ? 30 : 7) * 24 * 60 * 60 * 1000),
            },
        });
        // Update login streak
        const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
        if (user.lastLoginAt && user.lastLoginAt >= yesterday) {
            await postgres_1.prisma.user.update({
                where: { id: user.id },
                data: { loginStreak: { increment: 1 } },
            });
        }
        else {
            await postgres_1.prisma.user.update({
                where: { id: user.id },
                data: { loginStreak: 1 },
            });
        }
        logger_1.logger.info({ userId: user.id }, 'User logged in');
        return {
            success: true,
            user: sanitizeUser(user),
            accessToken,
            refreshToken,
        };
    }
    catch (error) {
        logger_1.logger.error({ error }, 'Login failed');
        return { success: false, error: 'Login failed' };
    }
}
/**
 * Refresh access token
 */
async function refreshTokens(refreshToken) {
    try {
        const decoded = (0, jwt_1.verifyRefreshToken)(refreshToken);
        if (!decoded) {
            return { success: false, error: 'Invalid refresh token' };
        }
        // Check if refresh token matches stored token
        const user = await postgres_1.prisma.user.findUnique({
            where: { id: decoded.id },
            select: { refreshToken: true, status: true, mfaEnabled: true },
        });
        if (!user || user.status !== 'ACTIVE') {
            return { success: false, error: 'User not found or inactive' };
        }
        // Verify stored refresh token
        const storedToken = user.refreshToken ? (0, jwt_1.decryptToken)(user.refreshToken) : null;
        if (storedToken !== refreshToken) {
            return { success: false, error: 'Token mismatch' };
        }
        // Rotate tokens
        const rotated = (0, jwt_1.rotateRefreshToken)(refreshToken);
        if (!rotated) {
            return { success: false, error: 'Token rotation failed' };
        }
        // Store new refresh token
        await postgres_1.prisma.user.update({
            where: { id: decoded.id },
            data: {
                refreshToken: (0, jwt_1.encryptToken)(rotated.refreshToken),
                sessionVersion: { increment: 1 },
            },
        });
        // Get updated user
        const updatedUser = await postgres_1.prisma.user.findUnique({
            where: { id: decoded.id },
        });
        return {
            success: true,
            user: sanitizeUser(updatedUser),
            accessToken: rotated.accessToken,
            refreshToken: rotated.refreshToken,
        };
    }
    catch (error) {
        logger_1.logger.error({ error }, 'Token refresh failed');
        return { success: false, error: 'Token refresh failed' };
    }
}
/**
 * Logout user
 */
async function logoutUser(userId) {
    try {
        // Invalidate refresh token
        await postgres_1.prisma.user.update({
            where: { id: userId },
            data: {
                refreshToken: null,
                sessionVersion: { increment: 1 },
            },
        });
        // Delete active sessions
        await postgres_1.prisma.session.deleteMany({
            where: { userId, expiresAt: { gt: new Date() } },
        });
        logger_1.logger.info({ userId }, 'User logged out');
    }
    catch (error) {
        logger_1.logger.error({ error, userId }, 'Logout failed');
    }
}
/**
 * Request password reset
 */
async function requestPasswordReset(email) {
    try {
        const user = await postgres_1.prisma.user.findUnique({
            where: { email: email.toLowerCase() },
        });
        if (!user) {
            // Don't reveal if email exists
            return { success: true };
        }
        // Generate reset token
        const resetToken = (0, uuid_1.v4)();
        const resetTokenExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
        await postgres_1.prisma.user.update({
            where: { id: user.id },
            data: {
                resetPasswordToken: resetToken,
                resetPasswordExpiry: resetTokenExpiry,
            },
        });
        // TODO: Send email with reset link
        logger_1.logger.info({ userId: user.id }, 'Password reset requested');
        return { success: true };
    }
    catch (error) {
        logger_1.logger.error({ error }, 'Password reset request failed');
        return { success: false, error: 'Failed to process request' };
    }
}
/**
 * Reset password
 */
async function resetPassword(token, password) {
    try {
        const user = await postgres_1.prisma.user.findFirst({
            where: {
                resetPasswordToken: token,
                resetPasswordExpiry: { gt: new Date() },
            },
        });
        if (!user) {
            return { success: false, error: 'Invalid or expired reset token' };
        }
        const passwordHash = await bcryptjs_1.default.hash(password, SALT_ROUNDS);
        await postgres_1.prisma.user.update({
            where: { id: user.id },
            data: {
                passwordHash,
                resetPasswordToken: null,
                resetPasswordExpiry: null,
                sessionVersion: { increment: 1 },
            },
        });
        // Invalidate all sessions
        await postgres_1.prisma.session.deleteMany({
            where: { userId: user.id },
        });
        logger_1.logger.info({ userId: user.id }, 'Password reset');
        return { success: true };
    }
    catch (error) {
        logger_1.logger.error({ error }, 'Password reset failed');
        return { success: false, error: 'Failed to reset password' };
    }
}
/**
 * Verify email
 */
async function verifyEmail(token) {
    try {
        // This would verify email verification token
        // For now, return success
        return { success: true };
    }
    catch (error) {
        return { success: false, error: 'Verification failed' };
    }
}
/**
 * Resend verification email
 */
async function resendVerificationEmail(userId) {
    try {
        // TODO: Send verification email
        return { success: true };
    }
    catch (error) {
        return { success: false, error: 'Failed to send verification email' };
    }
}
/**
 * Update user profile
 */
async function updateUserProfile(userId, data) {
    const user = await postgres_1.prisma.user.update({
        where: { id: userId },
        data: {
            firstName: data.firstName,
            lastName: data.lastName,
            age: data.age,
            language: data.language,
            persona: data.persona,
            complexity: data.complexity,
        },
        select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            age: true,
            language: true,
            persona: true,
            complexity: true,
            role: true,
            tokenBalance: true,
            subscriptionTier: true,
        },
    });
    return user;
}
/**
 * Sanitize user object for response
 */
function sanitizeUser(user) {
    const { passwordHash, resetPasswordToken, resetPasswordExpiry, mfaSecret, backupCodes, refreshToken, ...sanitized } = user;
    return sanitized;
}
exports.default = {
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
//# sourceMappingURL=service.js.map