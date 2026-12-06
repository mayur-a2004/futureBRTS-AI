/**
 * Encrypt sensitive data (tokens, PII, etc.)
 * Returns: salt:iv:authTag:encryptedData (all base64)
 */
export declare function encrypt(plaintext: string): string;
/**
 * Decrypt sensitive data
 * Input format: salt:iv:authTag:encryptedData (all base64)
 */
export declare function decrypt(ciphertext: string): string;
/**
 * Encrypt object to JSON string
 */
export declare function encryptObject<T extends Record<string, unknown>>(obj: T): string;
/**
 * Decrypt JSON string to object
 */
export declare function decryptObject<T extends Record<string, unknown>>(ciphertext: string): T;
/**
 * Hash password using bcrypt (for password storage)
 */
export declare function hashPassword(password: string): Promise<string>;
/**
 * Verify password against hash
 */
export declare function verifyPassword(password: string, hash: string): Promise<boolean>;
/**
 * Generate secure random token
 */
export declare function generateSecureToken(length?: number): string;
/**
 * Generate API key
 */
export declare function generateApiKey(prefix?: string): string;
/**
 * Hash data with SHA-256
 */
export declare function sha256(data: string): string;
/**
 * HMAC SHA-256
 */
export declare function hmacSha256(data: string, secret: string): string;
/**
 * Constant-time string comparison (prevent timing attacks)
 */
export declare function constantTimeCompare(a: string, b: string): boolean;
/**
 * Mask sensitive data for logging
 */
export declare function maskSensitiveData(data: string, visibleChars?: number): string;
/**
 * Encrypt file/buffer
 */
export declare function encryptBuffer(buffer: Buffer): {
    encrypted: Buffer;
    iv: Buffer;
    authTag: Buffer;
    salt: Buffer;
};
/**
 * Decrypt buffer
 */
export declare function decryptBuffer(encrypted: Buffer, iv: Buffer, authTag: Buffer, salt: Buffer): Buffer;
//# sourceMappingURL=encryption.d.ts.map