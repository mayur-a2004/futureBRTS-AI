import { useCallback, useEffect, useState } from 'react';
import {
    Coins,
    CreditCard,
    Smartphone,
    QrCode,
    Plus,
    RefreshCcw,
    TrendingUp,
    Search,
    ChevronRight,
    ShieldCheck,
    Loader2,
    Plug,
} from 'lucide-react';
import { toast } from 'react-toastify';
import { useI18n } from '@/i18n';

// ── ECONOMY & FINANCE HUB (admin) ────────────────────────────────────────────
// Every number on this screen is counted from the records the server sent. The
// payment gateway card is where the owner puts the Razorpay keys and says whether
// they are the TEST keys or the LIVE keys; the server seals the keys, checks that
// the key belongs to the mode, and can check the key against Razorpay for real.

interface Gateway {
    provider: string;
    name: string;
    isActive: boolean;
    mode: 'test' | 'live';
    metadata: { label?: string; description?: string; icon?: string };
    config: {
        mode: 'test' | 'live';
        apiKey: string;
        apiSecret: string;
        webhookSecret: string;
        upiId: string;
        merchantId: string;
    };
    keys: { apiKey: boolean; apiSecret: boolean; webhookSecret: boolean };
    updatedAt?: string;
}

interface Transaction {
    _id: string;
    type?: string;
    amount?: number;
    currency?: string;
    description?: string;
    status?: string;
    provider?: string;
    createdAt?: string;
    timestamp?: string;
    userId?: { firstName?: string; lastName?: string; email?: string } | string;
}

const money = (n?: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const when = (d?: string) => (d ? new Date(d).toLocaleString() : '—');

const nameOf = (u: Transaction['userId']) =>
    (u && typeof u === 'object')
        ? `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email || '—'
        : '—';

export default function EconomyManager() {
    const { t } = useI18n();
    const [gateways, setGateways] = useState<Gateway[]>([]);
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [saving, setSaving] = useState('');
    const [testing, setTesting] = useState('');
    const [testResult, setTestResult] = useState<Record<string, { ok: boolean; text: string }>>({});

    // the form of the Razorpay card
    const [mode, setMode] = useState<'test' | 'live'>('test');
    const [apiKey, setApiKey] = useState('');
    const [apiSecret, setApiSecret] = useState('');
    const [webhookSecret, setWebhookSecret] = useState('');

    const token = () => localStorage.getItem('fbrts_token') || '';

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const [gRes, tRes] = await Promise.all([
                fetch('/api/admin/settings/payment-gateway', { headers: { 'Authorization': `Bearer ${token()}` } }),
                fetch('/api/admin/transactions', { headers: { 'Authorization': `Bearer ${token()}` } }),
            ]);

            const gData = await gRes.json();
            const tData = await tRes.json();

            if (gData.success) {
                const list: Gateway[] = gData.gateways || [];
                setGateways(list);
                const razorpay = list.find((g) => g.provider === 'razorpay');
                if (razorpay) {
                    setMode(razorpay.mode === 'live' ? 'live' : 'test');
                    setApiKey('');
                    setApiSecret('');
                    setWebhookSecret('');
                }
            }
            if (tData.success) setTransactions(tData.transactions || []);
        } catch {
            toast.error(t('economy.loadFailed'));
        } finally {
            setIsLoading(false);
        }
    }, [t]);

    useEffect(() => { void fetchData(); }, [fetchData]);

    // ── the counted numbers (nothing is written in this file) ──
    const purchases = transactions.filter((t) => t.type === 'PURCHASE');
    const revenue = purchases.reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const tokenCirculation = transactions.reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const completed = transactions.filter((t) => String(t.status || '').toLowerCase() === 'completed').length;
    const successRate = transactions.length ? Math.round((completed / transactions.length) * 1000) / 10 : null;
    const razorpay = gateways.find((g) => g.provider === 'razorpay');

    const saveRazorpay = async (isActive: boolean) => {
        setSaving('razorpay');
        try {
            const res = await fetch('/api/admin/settings/payment-gateway', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token()}` },
                body: JSON.stringify({ provider: 'razorpay', mode, isActive, apiKey, apiSecret, webhookSecret }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                toast.error(data.error || t('economy.saveFailed'));
                return;
            }
            setApiKey(''); setApiSecret(''); setWebhookSecret('');
            toast.success(t('economy.saved'));
            await fetchData();
        } catch {
            toast.error(t('economy.saveFailed'));
        } finally {
            setSaving('');
        }
    };

    const testRazorpay = async () => {
        setTesting('razorpay');
        setTestResult((r) => ({ ...r, razorpay: { ok: false, text: t('economy.testing') } }));
        try {
            const res = await fetch('/api/admin/settings/payment-gateway/razorpay/test', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token()}` },
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                setTestResult((r) => ({ ...r, razorpay: { ok: false, text: data.error || t('economy.testFailed') } }));
                return;
            }
            setTestResult((r) => ({
                ...r,
                razorpay: { ok: true, text: `${data.message} (${data.latencyMs} ms)` },
            }));
        } catch {
            setTestResult((r) => ({ ...r, razorpay: { ok: false, text: t('economy.testFailed') } }));
        } finally {
            setTesting('');
        }
    };

    const toggleGateway = async (g: Gateway) => {
        try {
            const res = await fetch('/api/admin/settings/payment-gateway', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token()}` },
                body: JSON.stringify({ provider: g.provider, mode: g.mode, isActive: !g.isActive }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                toast.error(data.error || t('economy.saveFailed'));
                return;
            }
            await fetchData();
        } catch {
            toast.error(t('economy.saveFailed'));
        }
    };

    const saveUpiId = async (g: Gateway, upiId: string) => {
        try {
            const res = await fetch('/api/admin/settings/payment-gateway', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token()}` },
                body: JSON.stringify({ provider: g.provider, mode: g.mode, isActive: g.isActive, upiId }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                toast.error(data.error || t('economy.saveFailed'));
                return;
            }
            toast.success(t('economy.saved'));
            await fetchData();
        } catch {
            toast.error(t('economy.saveFailed'));
        }
    };

    const generateUPIQR = (upiId: string) => {
        if (!upiId) return null;
        const upiLink = `upi://pay?pa=${upiId}&pn=FutureBRTS&am=500&cu=INR&tn=TokenRecharge`;
        return `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(upiLink)}`;
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="text-3xl font-black text-white tracking-tighter">{t('economy.title')}</h1>
                    <p className="text-gray-400 mt-1 font-medium">{t('economy.subtitle')}</p>
                </div>
                <div className="flex gap-3">
                    <button
                        onClick={() => void fetchData()}
                        className="p-3 bg-white/5 border border-white/10 rounded-xl text-gray-400 hover:text-white"
                    >
                        <RefreshCcw size={20} className={isLoading ? 'animate-spin' : ''} />
                    </button>
                </div>
            </div>

            {/* the counted numbers */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                {[
                    { label: t('economy.totalRevenue'), val: money(revenue), icon: TrendingUp, color: 'emerald', note: t('economy.countedFromPurchases') },
                    { label: t('economy.tokenCirculation'), val: tokenCirculation.toLocaleString(), icon: Coins, color: 'amber', note: t('economy.countedFromLedger') },
                    { label: t('economy.activeTransactions'), val: String(transactions.length), icon: CreditCard, color: 'indigo', note: t('economy.countedRows') },
                    { label: t('economy.successRate'), val: successRate == null ? '—' : `${successRate}%`, icon: Smartphone, color: 'purple', note: t('economy.completedOverTotal') },
                ].map((stat, i) => (
                    <div key={i} className="p-6 rounded-[24px] bg-white/[0.02] border border-white/5 space-y-3">
                        <div className="flex items-center justify-between">
                            <stat.icon size={20} className={
                                stat.color === 'emerald' ? 'text-emerald-400' :
                                    stat.color === 'amber' ? 'text-amber-400' :
                                        stat.color === 'indigo' ? 'text-indigo-400' :
                                            'text-purple-400'
                            } />
                        </div>
                        <div>
                            <p className="text-2xl font-black text-white">{stat.val}</p>
                            <p className="text-[10px] uppercase tracking-widest text-gray-500 font-bold">{stat.label}</p>
                            <p className="text-[9px] text-gray-600 font-bold mt-1">{stat.note}</p>
                        </div>
                    </div>
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* ── the gateway control ── */}
                <div className="lg:col-span-2 space-y-6">
                    <div className="p-8 rounded-[32px] bg-white/[0.02] border border-white/5 space-y-8">
                        <h2 className="text-xl font-black text-white flex items-center gap-3">
                            <Smartphone className="text-indigo-400" size={24} /> {t('economy.paymentVectors')}
                        </h2>

                        {/* ── RAZORPAY: the keys and the mode ── */}
                        <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/5 space-y-5">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center">
                                        <CreditCard size={18} className="text-indigo-400" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-black text-white uppercase">Razorpay</p>
                                        <p className="text-[10px] text-gray-500 font-bold">
                                            {razorpay?.keys.apiKey
                                                ? `${t('economy.keySaved')} ${razorpay.config.apiKey}`
                                                : t('economy.noKey')}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => razorpay && void toggleGateway(razorpay)}
                                    className={`px-3 py-1 text-[10px] font-black uppercase tracking-widest rounded-full transition-all ${razorpay?.isActive ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-gray-500/10 text-gray-500 border border-white/10'}`}
                                >
                                    {razorpay?.isActive ? t('economy.active') : t('economy.offline')}
                                </button>
                            </div>

                            {/* the mode: test or live */}
                            <div className="space-y-2">
                                <p className="text-[10px] font-black text-gray-500 uppercase">{t('economy.mode')}</p>
                                <div className="inline-flex rounded-xl border border-white/10 overflow-hidden">
                                    {(['test', 'live'] as const).map((m) => (
                                        <button
                                            key={m}
                                            onClick={() => setMode(m)}
                                            className={`px-5 py-2 text-[11px] font-black uppercase tracking-widest transition-all ${mode === m
                                                ? (m === 'live' ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300')
                                                : 'bg-black/20 text-gray-500 hover:text-gray-300'}`}
                                        >
                                            {m === 'test' ? t('economy.testMode') : t('economy.liveMode')}
                                        </button>
                                    ))}
                                </div>
                                <p className="text-[10px] text-gray-500 leading-relaxed">
                                    {mode === 'live'
                                        ? t('economy.liveExplain')
                                        : t('economy.testExplain')}
                                </p>
                            </div>

                            {/* the keys */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <div className="space-y-1">
                                    <label className="text-[10px] font-black text-gray-500 uppercase">{t('economy.keyId')}</label>
                                    <input
                                        type="text"
                                        value={apiKey}
                                        onChange={(e) => setApiKey(e.target.value)}
                                        placeholder={razorpay?.keys.apiKey ? razorpay.config.apiKey : 'rzp_test_…'}
                                        className="w-full bg-black/40 border border-white/5 rounded-xl px-3 py-2 text-xs font-bold text-white outline-none focus:border-indigo-500/50"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-black text-gray-500 uppercase">{t('economy.keySecret')}</label>
                                    <input
                                        type="password"
                                        value={apiSecret}
                                        onChange={(e) => setApiSecret(e.target.value)}
                                        placeholder={razorpay?.keys.apiSecret ? razorpay.config.apiSecret : '••••'}
                                        className="w-full bg-black/40 border border-white/5 rounded-xl px-3 py-2 text-xs font-bold text-white outline-none focus:border-indigo-500/50"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-black text-gray-500 uppercase">{t('economy.webhookSecret')}</label>
                                    <input
                                        type="password"
                                        value={webhookSecret}
                                        onChange={(e) => setWebhookSecret(e.target.value)}
                                        placeholder={razorpay?.keys.webhookSecret ? razorpay.config.webhookSecret : '••••'}
                                        className="w-full bg-black/40 border border-white/5 rounded-xl px-3 py-2 text-xs font-bold text-white outline-none focus:border-indigo-500/50"
                                    />
                                </div>
                            </div>
                            <p className="text-[10px] text-gray-500 flex items-center gap-1">
                                <ShieldCheck size={12} className="text-emerald-400" /> {t('economy.keysSealed')}
                            </p>

                            <div className="flex flex-wrap items-center gap-3">
                                <button
                                    onClick={() => void saveRazorpay(razorpay?.isActive ?? false)}
                                    disabled={saving === 'razorpay'}
                                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-white text-black font-black text-[11px] uppercase tracking-widest rounded-xl hover:bg-gray-200 disabled:opacity-50"
                                >
                                    {saving === 'razorpay' ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                                    {t('economy.saveKeys')}
                                </button>
                                <button
                                    onClick={() => void testRazorpay()}
                                    disabled={testing === 'razorpay'}
                                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-white/5 border border-white/10 text-gray-300 font-black text-[11px] uppercase tracking-widest rounded-xl hover:bg-white/10 disabled:opacity-50"
                                >
                                    {testing === 'razorpay' ? <Loader2 size={14} className="animate-spin" /> : <Plug size={14} />}
                                    {t('economy.testConnection')}
                                </button>
                                {testResult.razorpay ? (
                                    <p className={`text-[10px] font-bold ${testResult.razorpay.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                                        {testResult.razorpay.text}
                                    </p>
                                ) : null}
                            </div>
                        </div>

                        {/* the other gateways */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {gateways.filter((g) => g.provider !== 'razorpay').map((g) => (
                                <div key={g.provider} className="p-6 rounded-2xl bg-white/[0.03] border border-white/5 space-y-4">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center">
                                                <CreditCard size={18} className="text-indigo-400" />
                                            </div>
                                            <div>
                                                <p className="text-sm font-black text-white uppercase">{g.name}</p>
                                                <p className="text-[10px] text-gray-500 font-bold">{g.provider}</p>
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => void toggleGateway(g)}
                                            className={`px-3 py-1 text-[10px] font-black uppercase tracking-widest rounded-full transition-all ${g.isActive ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-gray-500/10 text-gray-500 border border-white/10'}`}
                                        >
                                            {g.isActive ? t('economy.active') : t('economy.offline')}
                                        </button>
                                    </div>

                                    {g.provider === 'manual' || g.provider === 'phonepe' || g.provider === 'gpay' ? (
                                        <div className="space-y-4 pt-4 border-t border-white/5">
                                            <div className="space-y-2">
                                                <p className="text-[10px] font-black text-gray-500 uppercase">{t('economy.upiIdentity')}</p>
                                                <div className="flex gap-2">
                                                    <input
                                                        type="text"
                                                        defaultValue={g.config?.upiId}
                                                        placeholder="name@upi"
                                                        className="flex-1 bg-black/40 border border-white/5 rounded-xl px-4 py-2 text-xs font-bold text-white outline-none focus:border-indigo-500/50"
                                                        onBlur={(e) => void saveUpiId(g, e.target.value)}
                                                    />
                                                </div>
                                            </div>
                                            {g.config?.upiId ? (
                                                <div className="flex items-center justify-center p-4 bg-white rounded-xl">
                                                    <img src={generateUPIQR(g.config.upiId) || ''} alt="UPI QR" className="w-32 h-32" />
                                                </div>
                                            ) : null}
                                        </div>
                                    ) : (
                                        <div className="pt-4 border-t border-white/5">
                                            <p className="text-[10px] font-bold text-gray-500 italic">
                                                {g.keys.apiKey && g.keys.apiSecret ? t('economy.keysPresent') : t('economy.keysMissing')}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* the transactions that are really recorded */}
                    <div className="p-8 rounded-[32px] bg-white/[0.02] border border-white/5 space-y-6">
                        <h2 className="text-xl font-black text-white flex items-center gap-3">
                            <QrCode className="text-purple-400" size={24} /> {t('economy.transactionRegistry')}
                        </h2>

                        {transactions.length === 0 ? (
                            <p className="text-xs text-gray-500 py-6 text-center">{t('economy.noTransactions')}</p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left">
                                    <thead className="border-b border-white/5">
                                        <tr>
                                            <th className="px-4 py-4 text-[10px] font-black uppercase text-gray-500 tracking-widest">{t('economy.asset')}</th>
                                            <th className="px-4 py-4 text-[10px] font-black uppercase text-gray-500 tracking-widest">{t('economy.amount')}</th>
                                            <th className="px-4 py-4 text-[10px] font-black uppercase text-gray-500 tracking-widest">{t('economy.provider')}</th>
                                            <th className="px-4 py-4 text-[10px] font-black uppercase text-gray-500 tracking-widest">{t('economy.state')}</th>
                                            <th className="px-4 py-4 text-[10px] font-black uppercase text-gray-500 tracking-widest">{t('common.date')}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/5">
                                        {transactions.map((tr) => (
                                            <tr key={tr._id} className="hover:bg-white/[0.01]">
                                                <td className="px-4 py-4">
                                                    <p className="text-xs font-black text-white leading-none">{nameOf(tr.userId)}</p>
                                                    <p className="text-[9px] text-gray-600 font-bold mt-1">{tr.description}</p>
                                                </td>
                                                <td className="px-4 py-4">
                                                    <p className="text-xs font-black text-emerald-400">{money(tr.amount)}</p>
                                                    <p className="text-[9px] text-gray-600 font-bold mt-1">{tr.currency || 'INR'}</p>
                                                </td>
                                                <td className="px-4 py-4">
                                                    <span className="text-[10px] font-black uppercase text-gray-400">{tr.provider || tr.type || '—'}</span>
                                                </td>
                                                <td className="px-4 py-4">
                                                    <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${String(tr.status || '').toLowerCase() === 'completed' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'}`}>
                                                        {tr.status || '—'}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-4 text-[10px] text-gray-500">{when(tr.createdAt || tr.timestamp)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>

                {/* the search */}
                <div className="space-y-6">
                    <div className="p-8 rounded-[32px] bg-white/[0.02] border border-white/5 space-y-4">
                        <h3 className="text-xs font-black text-gray-500 uppercase tracking-widest">{t('economy.searchTransactions')}</h3>
                        <div className="relative group">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600 group-focus-within:text-indigo-400" size={16} />
                            <input
                                type="text"
                                placeholder={t('economy.searchPlaceholder')}
                                className="w-full pl-12 pr-4 py-3.5 bg-black/20 border border-white/5 rounded-2xl text-xs font-bold text-white outline-none focus:border-indigo-500/50"
                            />
                        </div>
                        <p className="text-[10px] text-gray-600">{t('economy.searchHint')}</p>
                    </div>
                </div>
            </div>
        </div>
    );
}
