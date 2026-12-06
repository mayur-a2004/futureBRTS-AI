import { Response } from 'express';
/**
 * Set authentication cookies
 */
export declare function setAuthCookies(res: Response, accessToken: string, refreshToken: string, rememberMe?: boolean): void;
/**
 * Clear authentication cookies
 */
export declare function clearAuthCookies(res: Response): void;
/**
 * Set session cookie
 */
export declare function setSessionCookie(res: Response, sessionId: string): void;
/**
 * Clear session cookie
 */
export declare function clearSessionCookie(res: Response): void;
/**
 * Get access token from cookies
 */
export declare function getAccessTokenFromCookies(req: any): string | null;
/**
 * Get refresh token from cookies
 */
export declare function getRefreshTokenFromCookies(req: any): string | null;
/**
 * Get session ID from cookies
 */
export declare function getSessionIdFromCookies(req: any): string | null;
/**
 * Set CSRF token cookie (for forms)
 */
export declare function setCSRFToken(res: Response, token: string): void;
/**
 * Get CSRF token from cookies
 */
export declare function getCSRFToken(req: any): string | null;
/**
 * Clear CSRF token cookie
 */
export declare function clearCSRFToken(res: Response): void;
declare const _default: {
    setAuthCookies: typeof setAuthCookies;
    clearAuthCookies: typeof clearAuthCookies;
    setSessionCookie: typeof setSessionCookie;
    clearSessionCookie: typeof clearSessionCookie;
    getAccessTokenFromCookies: typeof getAccessTokenFromCookies;
    getRefreshTokenFromCookies: typeof getRefreshTokenFromCookies;
    getSessionIdFromCookies: typeof getSessionIdFromCookies;
    setCSRFToken: typeof setCSRFToken;
    getCSRFToken: typeof getCSRFToken;
    clearCSRFToken: typeof clearCSRFToken;
};
export default _default;
//# sourceMappingURL=cookies.d.ts.map