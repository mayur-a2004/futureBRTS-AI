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
export declare function generateAccessToken(payload: Omit<TokenPayload, 'type'>): string;
/**
 * Generate refresh token (long-lived)
 */
export declare function generateRefreshToken(payload: Omit<TokenPayload, 'type'>): string;
/**
 * Generate both access and refresh tokens
 */
export declare function generateTokenPair(payload: Omit<TokenPayload, 'type'>): {
    accessToken: string;
    refreshToken: string;
};
/**
 * Verify access token
 */
export declare function verifyAccessToken(token: string): DecodedToken | null;
/**
 * Verify refresh token
 */
export declare function verifyRefreshToken(token: string): DecodedToken | null;
/**
 * Decode token without verification (for debugging)
 */
export declare function decodeToken(token: string): DecodedToken | null;
/**
 * Get token expiry time
 */
export declare function getTokenExpiry(token: string): Date | null;
/**
 * Check if token is expired
 */
export declare function isTokenExpired(token: string): boolean;
/**
 * Encrypt token for storage
 */
export declare function encryptToken(token: string): string;
/**
 * Decrypt token from storage
 */
export declare function decryptToken(encryptedToken: string): string;
/**
 * Extract token from Authorization header
 */
export declare function extractTokenFromHeader(authHeader: string | undefined): string | null;
/**
 * Create token for impersonation
 */
export declare function createImpersonationToken(adminId: string, targetUserId: string, targetUserEmail: string, targetUserRole: string): string;
/**
 * Verify impersonation token
 */
export declare function verifyImpersonationToken(token: string): {
    adminId: string;
    targetUserId: string;
} | null;
/**
 * Rotate refresh token (generate new pair)
 */
export declare function rotateRefreshToken(refreshToken: string): {
    accessToken: string;
    refreshToken: string;
} | null;
declare const _default: {
    generateAccessToken: typeof generateAccessToken;
    generateRefreshToken: typeof generateRefreshToken;
    generateTokenPair: typeof generateTokenPair;
    verifyAccessToken: typeof verifyAccessToken;
    verifyRefreshToken: typeof verifyRefreshToken;
    decodeToken: typeof decodeToken;
    getTokenExpiry: typeof getTokenExpiry;
    isTokenExpired: typeof isTokenExpired;
    encryptToken: typeof encryptToken;
    decryptToken: typeof decryptToken;
    extractTokenFromHeader: typeof extractTokenFromHeader;
    createImpersonationToken: typeof createImpersonationToken;
    verifyImpersonationToken: typeof verifyImpersonationToken;
    rotateRefreshToken: typeof rotateRefreshToken;
};
export default _default;
//# sourceMappingURL=jwt.d.ts.map