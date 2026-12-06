/**
 * Generate MFA secret and QR code
 */
export declare function generateMFASecret(userId: string, email: string): Promise<{
    secret: string;
    qrCodeUrl: string;
    backupCodes: string[];
}>;
/**
 * Verify MFA token
 */
export declare function verifyMFAToken(userId: string, token: string): Promise<boolean>;
/**
 * Enable MFA for user
 */
export declare function enableMFA(userId: string): Promise<{
    success: boolean;
    error?: string;
}>;
/**
 * Disable MFA for user
 */
export declare function disableMFA(userId: string, password: string, mfaToken: string): Promise<{
    success: boolean;
    error?: string;
}>;
/**
 * Generate new backup codes
 */
export declare function generateBackupCodes(userId: string): Promise<{
    success: boolean;
    backupCodes?: string[];
    error?: string;
}>;
/**
 * Get MFA status for user
 */
export declare function getMFAStatus(userId: string): Promise<{
    enabled: boolean;
    backupCodesRemaining: number;
}>;
/**
 * Verify backup code
 */
export declare function verifyBackupCode(userId: string, code: string): Promise<boolean>;
declare const _default: {
    generateMFASecret: typeof generateMFASecret;
    verifyMFAToken: typeof verifyMFAToken;
    enableMFA: typeof enableMFA;
    disableMFA: typeof disableMFA;
    generateBackupCodes: typeof generateBackupCodes;
    getMFAStatus: typeof getMFAStatus;
    verifyBackupCode: typeof verifyBackupCode;
};
export default _default;
//# sourceMappingURL=mfa.d.ts.map