// What a person's plan allows in the lead and data tools. One place for every limit; each number can be
// changed by the admin (Admin → settings, the key in brackets) without a release.
import { getDynamicConfig } from '../utils/dynamicConfig';

export type PlanName = 'free' | 'paid' | 'admin';

/** Paid = any tier but "free" that has not run out. The admin has no limits. */
export const planOf = (user: any): PlanName => {
    if (user?.role === 'admin') return 'admin';
    const tier = user?.subscriptionTier;
    if (tier && tier !== 'free' && (!user.subscriptionExpiresAt || new Date(user.subscriptionExpiresAt) > new Date())) return 'paid';
    return 'free';
};

// [setting key for free, setting key for paid, free default, paid default]
const LIMITS = {
    leadSearchesPerDay: ['LEADS_DAILY_LIMIT', 'LEADS_DAILY_LIMIT_PAID', 10, 50],
    leadsPerSearch: ['LEADS_MAX_PER_SEARCH', 'LEADS_MAX_PER_SEARCH_PAID', 100, 500],
    dataRowsPerFile: ['DATA_TOOL_FREE_ROWS', 'DATA_TOOL_PAID_ROWS', 5000, 100000],
    dataFilesPerDay: ['DATA_TOOL_DAILY_FILES', 'DATA_TOOL_DAILY_FILES_PAID', 20, 100],
    numberChecksPerMonth: ['NUMBER_CHECKS_FREE', 'NUMBER_CHECKS_PAID', 0, 10000],
} as const;
export type LimitName = keyof typeof LIMITS;

const ADMIN_MAX: Record<LimitName, number> = {
    leadSearchesPerDay: Infinity, leadsPerSearch: 500, dataRowsPerFile: 100000, dataFilesPerDay: Infinity, numberChecksPerMonth: Infinity,
};

const num = async (key: string, dflt: number) => {
    const n = Number(await getDynamicConfig(key, String(dflt)).catch(() => String(dflt)));
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : dflt;
};

export const limitFor = async (user: any, name: LimitName): Promise<number> => {
    const plan = planOf(user);
    if (plan === 'admin') return ADMIN_MAX[name];
    const [freeKey, paidKey, freeDflt, paidDflt] = LIMITS[name];
    return plan === 'paid' ? num(paidKey, paidDflt) : num(freeKey, freeDflt);
};

/** Every limit of this person, for the screens (Infinity is sent as null = no limit). */
export const limitsFor = async (user: any) => {
    const out: Record<string, number | null> = {};
    for (const name of Object.keys(LIMITS) as LimitName[]) {
        const v = await limitFor(user, name);
        out[name] = Number.isFinite(v) ? v : null;
    }
    return { plan: planOf(user), limits: out };
};

export const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
export const startOfMonth = () => { const d = startOfToday(); d.setDate(1); return d; };
