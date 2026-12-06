"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.encrypt = encrypt;
exports.decrypt = decrypt;
exports.encryptObject = encryptObject;
exports.decryptObject = decryptObject;
exports.hashPassword = hashPassword;
exports.verifyPassword = verifyPassword;
exports.generateSecureToken = generateSecureToken;
exports.generateApiKey = generateApiKey;
exports.sha256 = sha256;
exports.hmacSha256 = hmacSha256;
exports.constantTimeCompare = constantTimeCompare;
exports.maskSensitiveData = maskSensitiveData;
exports.encryptBuffer = encryptBuffer;
exports.decryptBuffer = decryptBuffer;
const crypto_1 = __importDefault(require("crypto"));
const ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32; // 256 bits
const IV_LENGTH = 16; // 128 bits
const AUTH_TAG_LENGTH = 16; // 128 bits
const SALT_LENGTH = 64; // 512 bits for PBKDF2
const ITERATIONS = 100000;
/**
 * Derive encryption key from master key using PBKDF2
 */
function deriveKey(masterKey, salt) {
    return crypto_1.default.pbkdf2Sync(masterKey, salt, ITERATIONS, KEY_LENGTH, 'sha256');
}
/**
 * Get master encryption key from environment
 */
function getMasterKey() {
    const key = process.env.ENCRYPTION_KEY || process.env.TOKEN_ENC_KEY;
    if (!key || key.length < 32) {
        throw new Error('ENCRYPTION_KEY must be at least 32 characters');
    }
    return key;
}
/**
 * Encrypt sensitive data (tokens, PII, etc.)
 * Returns: salt:iv:authTag:encryptedData (all base64)
 */
function encrypt(plaintext) {
    try {
        const masterKey = getMasterKey();
        const salt = crypto_1.default.randomBytes(SALT_LENGTH);
        const key = deriveKey(masterKey, salt);
        const iv = crypto_1.default.randomBytes(IV_LENGTH);
        const cipher = crypto_1.default.createCipheriv(ALGORITHM, key, iv, {
            authTagLength: AUTH_TAG_LENGTH,
        });
        let encrypted = cipher.update(plaintext, 'utf8', 'base64');
        encrypted += cipher.final('base64');
        const authTag = cipher.getAuthTag();
        // Combine: salt:iv:authTag:encryptedData
        return [
            salt.toString('base64'),
            iv.toString('base64'),
            authTag.toString('base64'),
            encrypted,
        ].join(':');
    }
    catch (error) {
        throw new Error(`Encryption failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}
/**
 * Decrypt sensitive data
 * Input format: salt:iv:authTag:encryptedData (all base64)
 */
function decrypt(ciphertext) {
    try {
        const masterKey = getMasterKey();
        const parts = ciphertext.split(':');
        if (parts.length !== 4) {
            throw new Error('Invalid ciphertext format');
        }
        const [saltB64, ivB64, authTagB64, encrypted] = parts;
        const salt = Buffer.from(saltB64, 'base64');
        const iv = Buffer.from(ivB64, 'base64');
        const authTag = Buffer.from(authTagB64, 'base64');
        const key = deriveKey(masterKey, salt);
        const decipher = crypto_1.default.createDecipheriv(ALGORITHM, key, iv, {
            authTagLength: AUTH_TAG_LENGTH,
        });
        decipher.setAuthTag(authTag);
        let decrypted = decipher.update(encrypted, 'base64', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    }
    catch (error) {
        throw new Error(`Decryption failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}
/**
 * Encrypt object to JSON string
 */
function encryptObject(obj) {
    return encrypt(JSON.stringify(obj));
}
/**
 * Decrypt JSON string to object
 */
function decryptObject(ciphertext) {
    return JSON.parse(decrypt(ciphertext));
}
/**
 * Hash password using bcrypt (for password storage)
 */
async function hashPassword(password) {
    const bcrypt = await import('bcryptjs');
    const saltRounds = 12;
    return bcrypt.hash(password, saltRounds);
}
/**
 * Verify password against hash
 */
async function verifyPassword(password, hash) {
    const bcrypt = await import('bcryptjs');
    return bcrypt.compare(password, hash);
}
/**
 * Generate secure random token
 */
function generateSecureToken(length = 32) {
    return crypto_1.default.randomBytes(length).toString('hex');
}
/**
 * Generate API key
 */
function generateApiKey(prefix = 'fos') {
    const timestamp = Date.now().toString(36);
    const randomPart = crypto_1.default.randomBytes(16).toString('base64url');
    return `${prefix}_${timestamp}_${randomPart}`;
}
/**
 * Hash data with SHA-256
 */
function sha256(data) {
    return crypto_1.default.createHash('sha256').update(data).digest('hex');
}
/**
 * HMAC SHA-256
 */
function hmacSha256(data, secret) {
    return crypto_1.default.createHmac('sha256', secret).update(data).digest('hex');
}
/**
 * Constant-time string comparison (prevent timing attacks)
 */
function constantTimeCompare(a, b) {
    if (a.length !== b.length)
        return false;
    let result = 0;
    for (let i = 0; i < a.length; i++) {
        result |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return result === 0;
}
/**
 * Mask sensitive data for logging
 */
function maskSensitiveData(data, visibleChars = 4) {
    if (data.length <= visibleChars * 2) {
        return '*'.repeat(data.length);
    }
    return data.substring(0, visibleChars) + '*'.repeat(data.length - visibleChars * 2) + data.substring(data.length - visibleChars);
}
/**
 * Encrypt file/buffer
 */
function encryptBuffer(buffer) {
    const masterKey = getMasterKey();
    const salt = crypto_1.default.randomBytes(SALT_LENGTH);
    const key = deriveKey(masterKey, salt);
    const iv = crypto_1.default.randomBytes(IV_LENGTH);
    const cipher = crypto_1.default.createCipheriv(ALGORITHM, key, iv, {
        authTagLength: AUTH_TAG_LENGTH,
    });
    const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return { encrypted, iv, authTag, salt };
}
/**
 * Decrypt buffer
 */
function decryptBuffer(encrypted, iv, authTag, salt) {
    const masterKey = getMasterKey();
    const key = deriveKey(masterKey, salt);
    const decipher = crypto_1.default.createDecipheriv(ALGORITHM, key, iv, {
        authTagLength: AUTH_TAG_LENGTH,
    });
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]);
}
//# sourceMappingURL=encryption.js.map