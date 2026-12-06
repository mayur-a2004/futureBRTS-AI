import Razorpay from 'razorpay';
import PaymentGateway from './payment-gateway.model';
import { readSecret, sealSecret, secretHint } from './paymentSecrets';

// ── The payment gateway of the admin panel ───────────────────────────────────
// The owner types the key id and the key secret of Razorpay in the admin panel and
// says whether the keys are the TEST keys or the LIVE keys. The keys are sealed
// before they are written (see paymentSecrets.ts) and never sent back to the browser.
//
// Razorpay names its test key ids "rzp_test_…" and its live key ids "rzp_live_…".
// The service checks that the key the owner typed belongs to the mode they chose, so
// a live order can never be made with a test key by accident.

export type GatewayMode = 'test' | 'live';

export const RAZORPAY_KEY_PREFIX: Record<GatewayMode, string> = {
    test: 'rzp_test_',
    live: 'rzp_live_',
};

export const detectRazorpayMode = (keyId: string): GatewayMode | null => {
    const k = String(keyId || '').trim();
    if (k.startsWith(RAZORPAY_KEY_PREFIX.test)) return 'test';
    if (k.startsWith(RAZORPAY_KEY_PREFIX.live)) return 'live';
    return null;
};

export class GatewayError extends Error {
    constructor(public status: number, public code: string, message: string) { super(message); this.name = 'GatewayError'; }
}

const PROVIDERS = ['razorpay', 'stripe', 'phonepe', 'gpay', 'manual'] as const;
export type GatewayProvider = typeof PROVIDERS[number];

const isProvider = (v: unknown): v is GatewayProvider =>
    typeof v === 'string' && (PROVIDERS as readonly string[]).includes(v);

/** What the admin screen may see: the mode, whether a key is saved, and the last four characters. */
export const gatewayForAdmin = (g: any) => {
    const obj = g.toObject ? g.toObject() : { ...g };
    const cfg = (obj.config || {}) as Record<string, any>;
    const apiKeyHint = secretHint(cfg.apiKey || '');
    const apiSecretHint = secretHint(cfg.apiSecret || '');
    const webhookHint = secretHint(cfg.webhookSecret || '');
    return {
        provider: obj.provider,
        name: obj.name,
        isActive: Boolean(obj.isActive),
        mode: (cfg.mode === 'live' ? 'live' : 'test') as GatewayMode,
        metadata: obj.metadata || {},
        config: {
            mode: cfg.mode === 'live' ? 'live' : 'test',
            apiKey: apiKeyHint.last4 ? `••••${apiKeyHint.last4}` : '',
            apiSecret: apiSecretHint.last4 ? `••••${apiSecretHint.last4}` : '',
            webhookSecret: webhookHint.last4 ? `••••${webhookHint.last4}` : '',
            upiId: cfg.upiId || '',
            merchantId: cfg.merchantId || '',
        },
        keys: {
            apiKey: apiKeyHint.saved,
            apiSecret: apiSecretHint.saved,
            webhookSecret: webhookHint.saved,
        },
        updatedAt: obj.updatedAt,
    };
};

export const listGatewaysForAdmin = async () => {
    const gateways = await PaymentGateway.find();
    return gateways.map(gatewayForAdmin);
};

export interface SaveGatewayInput {
    provider: string;
    mode?: string;
    isActive?: boolean;
    apiKey?: string;
    apiSecret?: string;
    webhookSecret?: string;
    upiId?: string;
    merchantId?: string;
    metadata?: Record<string, any>;
}

/** Writes the gateway the owner configured. A blank key field means "keep the saved key". */
export const saveGateway = async (input: SaveGatewayInput) => {
    if (!isProvider(input.provider)) {
        throw new GatewayError(400, 'VALIDATION_FAILED', `Unknown payment provider "${input.provider}".`);
    }
    const provider = input.provider;

    const mode: GatewayMode = input.mode === 'live' ? 'live' : 'test';
    const existing = await PaymentGateway.findOne({ provider });

    const existingConfig: any = existing?.config ? (existing.config as any) : {};
    const config: Record<string, any> = {
        ...(typeof existingConfig.toObject === 'function' ? existingConfig.toObject() : existingConfig),
    };
    config.mode = mode;

    const sealIfGiven = (field: 'apiKey' | 'apiSecret' | 'webhookSecret') => {
        const given = String((input as any)[field] || '').trim();
        if (given) config[field] = sealSecret(given);
    };
    sealIfGiven('apiKey');
    sealIfGiven('apiSecret');
    sealIfGiven('webhookSecret');

    if (input.upiId !== undefined) config.upiId = String(input.upiId || '').trim();
    if (input.merchantId !== undefined) config.merchantId = String(input.merchantId || '').trim();

    // the mode must match the key that was typed: a live key in test mode would charge real money
    const plainKey = readSecret(config.apiKey || '');
    if (plainKey) {
        const detected = detectRazorpayMode(plainKey);
        if (provider === 'razorpay' && detected && detected !== mode) {
            throw new GatewayError(
                400,
                'MODE_MISMATCH',
                `That key id is a ${detected} key (${RAZORPAY_KEY_PREFIX[detected]}…) but the mode is set to ${mode}. Put the matching keys in, or change the mode.`,
            );
        }
    }

    const isActive = input.isActive === undefined ? Boolean(existing?.isActive) : Boolean(input.isActive);
    if (isActive && provider === 'razorpay') {
        const key = readSecret(config.apiKey || '');
        const secret = readSecret(config.apiSecret || '');
        if (!key || !secret) {
            throw new GatewayError(400, 'NOT_CONFIGURED', 'Save the key id and the key secret before switching the gateway on.');
        }
    }

    const gateway = await PaymentGateway.findOneAndUpdate(
        { provider },
        {
            $set: {
                config,
                isActive,
                ...(input.metadata ? { metadata: input.metadata } : {}),
                ...(existing?.name ? {} : { name: provider.charAt(0).toUpperCase() + provider.slice(1) }),
                ...(existing?.metadata ? {} : { metadata: { label: provider, description: '', icon: 'CreditCard' } }),
            },
        },
        { upsert: true, new: true },
    );
    return gatewayForAdmin(gateway);
};

/** A real check against the provider: the key is used to read the payments of the account. */
export const testGatewayConnection = async (provider: string) => {
    if (!isProvider(provider)) {
        throw new GatewayError(400, 'VALIDATION_FAILED', `Unknown payment provider "${provider}".`);
    }
    if (provider !== 'razorpay') {
        throw new GatewayError(501, 'NOT_CONFIGURED', 'Only Razorpay can be checked this way at the moment.');
    }
    const gateway = await PaymentGateway.findOne({ provider });
    if (!gateway) throw new GatewayError(404, 'NOT_FOUND', 'This gateway has not been set up yet.');

    const cfg: any = gateway.config || {};
    const key = readSecret(cfg.apiKey || '');
    const secret = readSecret(cfg.apiSecret || '');
    if (!key || !secret) {
        throw new GatewayError(501, 'NOT_CONFIGURED', 'There is no key saved for Razorpay yet.');
    }

    const instance = new Razorpay({ key_id: key, key_secret: secret });
    const startedAt = Date.now();
    try {
        const result: any = await instance.payments.all({ count: 1 });
        const count = Array.isArray(result?.items) ? result.items.length : null;
        return {
            success: true,
            provider,
            mode: (cfg.mode === 'live' ? 'live' : 'test') as GatewayMode,
            latencyMs: Date.now() - startedAt,
            message: 'Razorpay accepted the key. The account answered.',
            paymentsOnRecord: count,
        };
    } catch (err: any) {
        const status = err?.statusCode || err?.status;
        const message = String(err?.error?.description || err?.message || 'Razorpay refused the key.');
        throw new GatewayError(
            status === 400 || status === 401 ? 400 : 502,
            status === 401 ? 'BAD_KEY' : 'PROVIDER_ERROR',
            message,
        );
    }
};
