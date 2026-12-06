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
export declare function registerUser(data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    age?: number;
    language?: string;
    role?: string;
    inviteCode?: string;
}): Promise<RegisterResult>;
/**
 * Login user
 */
export declare function loginUser(data: {
    email: string;
    password: string;
    rememberMe?: boolean;
    mfaCode?: string;
}): Promise<LoginResult>;
/**
 * Refresh access token
 */
export declare function refreshTokens(refreshToken: string): Promise<LoginResult>;
/**
 * Logout user
 */
export declare function logoutUser(userId: string): Promise<void>;
/**
 * Request password reset
 */
export declare function requestPasswordReset(email: string): Promise<{
    success: boolean;
    error?: string;
}>;
/**
 * Reset password
 */
export declare function resetPassword(token: string, password: string): Promise<{
    success: boolean;
    error?: string;
}>;
/**
 * Verify email
 */
export declare function verifyEmail(token: string): Promise<{
    success: boolean;
    error?: string;
}>;
/**
 * Resend verification email
 */
export declare function resendVerificationEmail(userId: string): Promise<{
    success: boolean;
    error?: string;
}>;
/**
 * Update user profile
 */
export declare function updateUserProfile(userId: string, data: {
    firstName?: string;
    lastName?: string;
    age?: number;
    language?: string;
    persona?: string;
    complexity?: string;
}): Promise<any>;
declare const _default: {
    registerUser: typeof registerUser;
    loginUser: typeof loginUser;
    refreshTokens: typeof refreshTokens;
    logoutUser: typeof logoutUser;
    requestPasswordReset: typeof requestPasswordReset;
    resetPassword: typeof resetPassword;
    verifyEmail: typeof verifyEmail;
    resendVerificationEmail: typeof resendVerificationEmail;
    updateUserProfile: typeof updateUserProfile;
};
export default _default;
//# sourceMappingURL=service.d.ts.map