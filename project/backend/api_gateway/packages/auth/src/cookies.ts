import { Response } from 'express';
import { logger } from '@future-os/shared/logger';

const ACCESS_TOKEN_COOKIE = 'fbrts_token';
const REFRESH_TOKEN_COOKIE = 'fbrts_refresh';
const SESSION_COOKIE = 'fbrts_session';

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  domain: process.env.COOKIE_DOMAIN || undefined,
};

const REFRESH_COOKIE_OPTIONS = {
  ...COOKIE_OPTIONS,
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

const ACCESS_COOKIE_OPTIONS = {
  ...COOKIE_OPTIONS,
  maxAge: 15 * 60 * 1000, // 15 minutes
};

const SESSION_COOKIE_OPTIONS = {
  ...COOKIE_OPTIONS,
  maxAge: 24 * 60 * 60 * 1000, // 24 hours
};

/**
 * Set authentication cookies
 */
export function setAuthCookies(
  res: Response,
  accessToken: string,
  refreshToken: string,
  rememberMe: boolean = false
): void {
  // Set access token (short-lived)
  res.cookie(ACCESS_TOKEN_COOKIE, accessToken, {
    ...ACCESS_COOKIE_OPTIONS,
    maxAge: rememberMe ? 30 * 24 * 60 * 60 * 1000 : 15 * 60 * 1000, // 30 days if remember me
  });

  // Set refresh token (long-lived)
  res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, REFRESH_COOKIE_OPTIONS);

  logger.debug('Auth cookies set');
}

/**
 * Clear authentication cookies
 */
export function clearAuthCookies(res: Response): void {
  res.clearCookie(ACCESS_TOKEN_COOKIE, COOKIE_OPTIONS);
  res.clearCookie(REFRESH_TOKEN_COOKIE, COOKIE_OPTIONS);
  res.clearCookie(SESSION_COOKIE, COOKIE_OPTIONS);

  logger.debug('Auth cookies cleared');
}

/**
 * Set session cookie
 */
export function setSessionCookie(res: Response, sessionId: string): void {
  res.cookie(SESSION_COOKIE, sessionId, SESSION_COOKIE_OPTIONS);
}

/**
 * Clear session cookie
 */
export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, COOKIE_OPTIONS);
}

/**
 * Get access token from cookies
 */
export function getAccessTokenFromCookies(req: any): string | null {
  return req.cookies?.[ACCESS_TOKEN_COOKIE] || null;
}

/**
 * Get refresh token from cookies
 */
export function getRefreshTokenFromCookies(req: any): string | null {
  return req.cookies?.[REFRESH_TOKEN_COOKIE] || null;
}

/**
 * Get session ID from cookies
 */
export function getSessionIdFromCookies(req: any): string | null {
  return req.cookies?.[SESSION_COOKIE] || null;
}

/**
 * Set CSRF token cookie (for forms)
 */
export function setCSRFToken(res: Response, token: string): void {
  res.cookie('csrf_token', token, {
    ...COOKIE_OPTIONS,
    maxAge: 60 * 60 * 1000, // 1 hour
    sameSite: 'strict',
  });
}

/**
 * Get CSRF token from cookies
 */
export function getCSRFToken(req: any): string | null {
  return req.cookies?.['csrf_token'] || null;
}

/**
 * Clear CSRF token cookie
 */
export function clearCSRFToken(res: Response): void {
  res.clearCookie('csrf_token', COOKIE_OPTIONS);
}

export default {
  setAuthCookies,
  clearAuthCookies,
  setSessionCookie,
  clearSessionCookie,
  getAccessTokenFromCookies,
  getRefreshTokenFromCookies,
  getSessionIdFromCookies,
  setCSRFToken,
  getCSRFToken,
  clearCSRFToken,
};