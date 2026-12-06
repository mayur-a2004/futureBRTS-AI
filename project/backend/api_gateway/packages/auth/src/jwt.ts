import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '@future-os/shared/logger';
import { encrypt, decrypt } from '@future-os/shared/encryption';

const ACCESS_TOKEN_SECRET = process.env.JWT_ACCESS_SECRET || 'dev-access-secret-change-in-production';
const REFRESH_TOKEN_SECRET = process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-in-production';
const ACCESS_TOKEN_EXPIRY = process.env.JWT_ACCESS_EXPIRY || '15m';
const REFRESH_TOKEN_EXPIRY = process.env.JWT_REFRESH_EXPIRY || '7d';

export interface TokenPayload {
  id: string;
  email: string;
  role: string;
  persona: string;
  sessionId: string;
  type: 'access' | 'refresh';
}

export interface DecodedToken extends TokenPayload {
  iat: number;
  exp: number;
}

/**
 * Generate access token (short-lived)
 */
export function generateAccessToken(payload: Omit<TokenPayload, 'type'>): string {
  return jwt.sign(
    { ...payload, type: 'access' },
    ACCESS_TOKEN_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRY, jwtid: uuidv4() }
  );
}

/**
 * Generate refresh token (long-lived)
 */
export function generateRefreshToken(payload: Omit<TokenPayload, 'type'>): string {
  return jwt.sign(
    { ...payload, type: 'refresh' },
    REFRESH_TOKEN_SECRET,
    { expiresIn: REFRESH_TOKEN_EXPIRY, jwtid: uuidv4() }
  );
}

/**
 * Generate both access and refresh tokens
 */
export function generateTokenPair(payload: Omit<TokenPayload, 'type'>): { accessToken: string; refreshToken: string } {
  return {
    accessToken: generateAccessToken(payload),
    refreshToken: generateRefreshToken(payload),
  };
}

/**
 * Verify access token
 */
export function verifyAccessToken(token: string): DecodedToken | null {
  try {
    return jwt.verify(token, ACCESS_TOKEN_SECRET) as DecodedToken;
  } catch (error) {
    logger.warn({ error: error instanceof Error ? error.message : 'Unknown error' }, 'Access token verification failed');
    return null;
  }
}

/**
 * Verify refresh token
 */
export function verifyRefreshToken(token: string): DecodedToken | null {
  try {
    return jwt.verify(token, REFRESH_TOKEN_SECRET) as DecodedToken;
  } catch (error) {
    logger.warn({ error: error instanceof Error ? error.message : 'Unknown error' }, 'Refresh token verification failed');
    return null;
  }
}

/**
 * Decode token without verification (for debugging)
 */
export function decodeToken(token: string): DecodedToken | null {
  try {
    return jwt.decode(token) as DecodedToken;
  } catch {
    return null;
  }
}

/**
 * Get token expiry time
 */
export function getTokenExpiry(token: string): Date | null {
  const decoded = decodeToken(token);
  if (!decoded || !decoded.exp) return null;
  return new Date(decoded.exp * 1000);
}

/**
 * Check if token is expired
 */
export function isTokenExpired(token: string): boolean {
  const expiry = getTokenExpiry(token);
  if (!expiry) return true;
  return new Date() > expiry;
}

/**
 * Encrypt token for storage
 */
export function encryptToken(token: string): string {
  return encrypt(token);
}

/**
 * Decrypt token from storage
 */
export function decryptToken(encryptedToken: string): string {
  return decrypt(encryptedToken);
}

/**
 * Extract token from Authorization header
 */
export function extractTokenFromHeader(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') return null;
  return parts[1];
}

/**
 * Create token for impersonation
 */
export function createImpersonationToken(
  adminId: string,
  targetUserId: string,
  targetUserEmail: string,
  targetUserRole: string
): string {
  return jwt.sign(
    {
      id: targetUserId,
      email: targetUserEmail,
      role: targetUserRole,
      persona: 'ADULT',
      sessionId: uuidv4(),
      type: 'access',
      impersonatedBy: adminId,
    },
    ACCESS_TOKEN_SECRET,
    { expiresIn: '1h', jwtid: uuidv4() }
  );
}

/**
 * Verify impersonation token
 */
export function verifyImpersonationToken(token: string): { adminId: string; targetUserId: string } | null {
  const decoded = verifyAccessToken(token);
  if (!decoded || !('impersonatedBy' in decoded)) return null;

  return {
    adminId: (decoded as any).impersonatedBy,
    targetUserId: decoded.id,
  };
}

/**
 * Rotate refresh token (generate new pair)
 */
export function rotateRefreshToken(refreshToken: string): { accessToken: string; refreshToken: string } | null {
  const decoded = verifyRefreshToken(refreshToken);
  if (!decoded) return null;

  const { type, iat, exp, jti, ...payload } = decoded;
  return generateTokenPair(payload);
}

export default {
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