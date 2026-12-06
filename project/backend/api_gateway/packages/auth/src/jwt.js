"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateAccessToken = generateAccessToken;
exports.generateRefreshToken = generateRefreshToken;
exports.generateTokenPair = generateTokenPair;
exports.verifyAccessToken = verifyAccessToken;
exports.verifyRefreshToken = verifyRefreshToken;
exports.decodeToken = decodeToken;
exports.getTokenExpiry = getTokenExpiry;
exports.isTokenExpired = isTokenExpired;
exports.encryptToken = encryptToken;
exports.decryptToken = decryptToken;
exports.extractTokenFromHeader = extractTokenFromHeader;
exports.createImpersonationToken = createImpersonationToken;
exports.verifyImpersonationToken = verifyImpersonationToken;
exports.rotateRefreshToken = rotateRefreshToken;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const uuid_1 = require("uuid");
const logger_1 = require("@future-os/shared/logger");
const encryption_1 = require("@future-os/shared/encryption");
const ACCESS_TOKEN_SECRET = process.env.JWT_ACCESS_SECRET || 'dev-access-secret-change-in-production';
const REFRESH_TOKEN_SECRET = process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-in-production';
const ACCESS_TOKEN_EXPIRY = process.env.JWT_ACCESS_EXPIRY || '15m';
const REFRESH_TOKEN_EXPIRY = process.env.JWT_REFRESH_EXPIRY || '7d';
/**
 * Generate access token (short-lived)
 */
function generateAccessToken(payload) {
    return jsonwebtoken_1.default.sign({ ...payload, type: 'access' }, ACCESS_TOKEN_SECRET, { expiresIn: ACCESS_TOKEN_EXPIRY, jwtid: (0, uuid_1.v4)() });
}
/**
 * Generate refresh token (long-lived)
 */
function generateRefreshToken(payload) {
    return jsonwebtoken_1.default.sign({ ...payload, type: 'refresh' }, REFRESH_TOKEN_SECRET, { expiresIn: REFRESH_TOKEN_EXPIRY, jwtid: (0, uuid_1.v4)() });
}
/**
 * Generate both access and refresh tokens
 */
function generateTokenPair(payload) {
    return {
        accessToken: generateAccessToken(payload),
        refreshToken: generateRefreshToken(payload),
    };
}
/**
 * Verify access token
 */
function verifyAccessToken(token) {
    try {
        return jsonwebtoken_1.default.verify(token, ACCESS_TOKEN_SECRET);
    }
    catch (error) {
        logger_1.logger.warn({ error: error instanceof Error ? error.message : 'Unknown error' }, 'Access token verification failed');
        return null;
    }
}
/**
 * Verify refresh token
 */
function verifyRefreshToken(token) {
    try {
        return jsonwebtoken_1.default.verify(token, REFRESH_TOKEN_SECRET);
    }
    catch (error) {
        logger_1.logger.warn({ error: error instanceof Error ? error.message : 'Unknown error' }, 'Refresh token verification failed');
        return null;
    }
}
/**
 * Decode token without verification (for debugging)
 */
function decodeToken(token) {
    try {
        return jsonwebtoken_1.default.decode(token);
    }
    catch {
        return null;
    }
}
/**
 * Get token expiry time
 */
function getTokenExpiry(token) {
    const decoded = decodeToken(token);
    if (!decoded || !decoded.exp)
        return null;
    return new Date(decoded.exp * 1000);
}
/**
 * Check if token is expired
 */
function isTokenExpired(token) {
    const expiry = getTokenExpiry(token);
    if (!expiry)
        return true;
    return new Date() > expiry;
}
/**
 * Encrypt token for storage
 */
function encryptToken(token) {
    return (0, encryption_1.encrypt)(token);
}
/**
 * Decrypt token from storage
 */
function decryptToken(encryptedToken) {
    return (0, encryption_1.decrypt)(encryptedToken);
}
/**
 * Extract token from Authorization header
 */
function extractTokenFromHeader(authHeader) {
    if (!authHeader)
        return null;
    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer')
        return null;
    return parts[1];
}
/**
 * Create token for impersonation
 */
function createImpersonationToken(adminId, targetUserId, targetUserEmail, targetUserRole) {
    return jsonwebtoken_1.default.sign({
        id: targetUserId,
        email: targetUserEmail,
        role: targetUserRole,
        persona: 'ADULT',
        sessionId: (0, uuid_1.v4)(),
        type: 'access',
        impersonatedBy: adminId,
    }, ACCESS_TOKEN_SECRET, { expiresIn: '1h', jwtid: (0, uuid_1.v4)() });
}
/**
 * Verify impersonation token
 */
function verifyImpersonationToken(token) {
    const decoded = verifyAccessToken(token);
    if (!decoded || !('impersonatedBy' in decoded))
        return null;
    return {
        adminId: decoded.impersonatedBy,
        targetUserId: decoded.id,
    };
}
/**
 * Rotate refresh token (generate new pair)
 */
function rotateRefreshToken(refreshToken) {
    const decoded = verifyRefreshToken(refreshToken);
    if (!decoded)
        return null;
    const { type, iat, exp, jti, ...payload } = decoded;
    return generateTokenPair(payload);
}
exports.default = {
    generateAccessToken,
    generateRefreshToken,
    generateTokenPair,
    verifyAccessToken,
    verifyRefreshToken,
    decodeToken,
    getTokenExpiry,
    isTokenExpired,
    encryptToken,
    decryptToken,
    extractTokenFromHeader,
    createImpersonationToken,
    verifyImpersonationToken,
    rotateRefreshToken,
};
//# sourceMappingURL=jwt.js.map