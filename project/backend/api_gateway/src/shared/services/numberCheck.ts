// "Is this number switched on?" needs a paid number-check (HLR lookup) provider. None is connected yet:
// the owner picks one, then its adapter is added here and the admin saves NUMBER_CHECK_PROVIDER and
// NUMBER_CHECK_API_KEY. Until then every check answers 501 NOT_CONFIGURED and nothing is guessed.
import { getDynamicConfig } from '../utils/dynamicConfig';

export type NumberState = 'ON' | 'OFF' | 'UNKNOWN';
export interface NumberResult { number: string; state: NumberState; operator?: string; ported?: boolean }

/** One provider: takes numbers in +91… form and the key, answers what the network said for each. */
export interface NumberCheckAdapter {
    label: string;
    check(numbers: string[], apiKey: string): Promise<NumberResult[]>;
}

// No adapter is written yet: one is added only for a provider the owner has chosen and given a key for.
const ADAPTERS: Record<string, NumberCheckAdapter> = {};

export const numberCheckStatus = async (): Promise<{ connected: boolean; provider: string; reason: string }> => {
    const provider = String(await getDynamicConfig('NUMBER_CHECK_PROVIDER', '') || '').toLowerCase();
    if (!provider) return { connected: false, provider: '', reason: 'No number-check (HLR) provider is connected.' };
    if (!ADAPTERS[provider]) return { connected: false, provider, reason: `"${provider}" has no adapter in this version.` };
    const key = await getDynamicConfig('NUMBER_CHECK_API_KEY', '');
    if (!key) return { connected: false, provider, reason: `The key for "${provider}" is not saved.` };
    return { connected: true, provider, reason: '' };
};
