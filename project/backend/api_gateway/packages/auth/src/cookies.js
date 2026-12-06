"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setAuthCookies = setAuthCookies;
exports.clearAuthCookies = clearAuthCookies;
exports.setSessionCookie = setSessionCookie;
exports.clearSessionCookie = clearSessionCookie;
exports.getAccessTokenFromCookies = getAccessTokenFromCookies;
exports.getRefreshTokenFromCookies = getRefreshTokenFromCookies;
exports.getSessionIdFromCookies = getSessionIdFromCookies;
exports.setCSRFToken = setCSRFToken;
exports.getCSRFToken = getCSRFToken;
exports.clearCSRFToken = clearCSRFToken;
const logger_1 = require("@future-os/shared/logger");
const ACCESS_TOKEN_COOKIE = 'fbrts_token';
const REFRESH_TOKEN_COOKIE = 'fbrts_refresh';
const SESSION_COOKIE = 'fbrts_session';
const COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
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
function setAuthCookies(res, accessToken, refreshToken, rememberMe = false) {
    // Set access token (short-lived)
    res.cookie(ACCESS_TOKEN_COOKIE, accessToken, {
        ...ACCESS_COOKIE_OPTIONS,
        maxAge: rememberMe ? 30 * 24 * 60 * 60 * 1000 : 15 * 60 * 1000, // 30 days if remember me
    });
    // Set refresh token (long-lived)
    res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, REFRESH_COOKIE_OPTIONS);
    logger_1.logger.debug('Auth cookies set');
}
/**
 * Clear authentication cookies
 */
function clearAuthCookies(res) {
    res.clearCookie(ACCESS_TOKEN_COOKIE, COOKIE_OPTIONS);
    res.clearCookie(REFRESH_TOKEN_COOKIE, COOKIE_OPTIONS);
    res.clearCookie(SESSION_COOKIE, COOKIE_OPTIONS);
    logger_1.logger.debug('Auth cookies cleared');
}
/**
 * Set session cookie
 */
function setSessionCookie(res, sessionId) {
    res.cookie(SESSION_COOKIE, sessionId, SESSION_COOKIE_OPTIONS);
}
/**
 * Clear session cookie
 */
function clearSessionCookie(res) {
    res.clearCookie(SESSION_COOKIE, COOKIE_OPTIONS);
}
/**
 * Get access token from cookies
 */
function getAccessTokenFromCookies(req) {
    return req.cookies?.[ACCESS_TOKEN_COOKIE] || null;
}
/**
 * Get refresh token from cookies
 */
function getRefreshTokenFromCookies(req) {
    return req.cookies?.[REFRESH_TOKEN_COOKIE] || null;
}
/**
 * Get session ID from cookies
 */
function getSessionIdFromCookies(req) {
    return req.cookies?.[SESSION_COOKIE] || null;
}
/**
 * Set CSRF token cookie (for forms)
 */
function setCSRFToken(res, token) {
    res.cookie('csrf_token', token, {
        ...COOKIE_OPTIONS,
        maxAge: 60 * 60 * 1000, // 1 hour
        sameSite: 'strict',
    });
}
/**
 * Get CSRF token from cookies
 */
function getCSRFToken(req) {
    return req.cookies?.['csrf_token'] || null;
}
/**
 * Clear CSRF token cookie
 */
function clearCSRFToken(res) {
    res.clearCookie('csrf_token', COOKIE_OPTIONS);
}
exports.default = {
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
//# sourceMappingURL=cookies.js.map