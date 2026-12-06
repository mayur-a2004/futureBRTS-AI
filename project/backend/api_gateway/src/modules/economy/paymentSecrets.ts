import crypto from 'crypto';

// ── The keys of the payment gateway are never stored as plain text ────────────
// The owner types the Razorpay key id and secret in the admin panel. They are sealed
// here (AES-256-GCM) with a key that comes from the .env of the owner
// (PAYMENT_ENC_KEY). The browser never receives them back: the admin screen shows
// only whether a key is saved and its last four characters.
//
// A key that is already sealed is not sealed twice: the admin sends a blank field
// to mean "keep the key that is saved".

const encKey = () => {
    const k = process.env.PAYMENT_ENC_KEY || '';
    if (!k) throw new Error('PAYMENT_ENC_KEY is not set in the .env of the owner');
    return crypto.createHash('sha256').update(k).digest();
};

export const sealSecret = (plain: string): string => {
    if (!plain) return '';
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', encKey(), iv);
    const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
    return `p1:${iv.toString('base64url')}:${c.getAuthTag().toString('base64url')}:${body.toString('base64url')}`;
};

export const openSecret = (sealed: string): string => {
    const raw = String(sealed || '');
    if (!raw) return '';
    if (!raw.startsWith('p1:')) return ''; // a key that was saved before sealing is not used
    const [, iv, tag, body] = raw.split(':');
    if (!iv || !tag || !body) return '';
    const d = crypto.createDecipheriv('aes-256-gcm', encKey(), Buffer.from(iv, 'base64url'));
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(body, 'base64url')), d.final()]).toString('utf8');
};

export const isSealed = (v: unknown): boolean => typeof v === 'string' && v.startsWith('p1:');

/** What the admin screen may see: saved or not, and the last four characters. */
export const secretHint = (sealed: string): { saved: boolean; last4: string } => {
    const raw = String(sealed || '');
    if (!raw) return { saved: false, last4: '' };
    if (!isSealed(raw)) return { saved: false, last4: '' };
    let plain = '';
    try { plain = openSecret(raw); } catch { return { saved: false, last4: '' }; }
    return { saved: Boolean(plain), last4: plain.slice(-4) };
};

/** The plain key, for the server that talks to the provider. Never leaves the server. */
export const readSecret = (sealed: string): string => {
    const raw = String(sealed || '');
    if (!raw) return '';
    if (isSealed(raw)) return openSecret(raw);
    return ''; // an unsealed key is refused: it would sit in the database as plain text
};
