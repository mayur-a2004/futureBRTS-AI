import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Brain, Loader2, Globe, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import UniverseBackground from '@/components/ui/UniverseBackground';
import { useI18n } from '@/i18n';

interface Audit {
    _id: string;
    url: string;
    score?: number;
    status: 'PENDING' | 'COMPLETED' | 'FAILED';
    failureReason?: string;
    strategy?: string;
    pillars?: Record<string, any>;
    competitors?: { name: string; gap: string; attack_vector?: string }[];
    createdAt: string;
}

export default function BusinessWarRoom() {
    const { t } = useI18n();
    const [url, setUrl] = useState('');
    const [audits, setAudits] = useState<Audit[]>([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [selected, setSelected] = useState<Audit | null>(null);

    const token = () => localStorage.getItem('fbrts_token') || localStorage.getItem('token') || localStorage.getItem('minerva_token') || '';

    const loadAudits = useCallback(async () => {
        try {
            const res = await fetch('/api/war-room/audits', {
                headers: { 'Authorization': `Bearer ${token()}` }
            });
            const data = await res.json();
            if (data.success) setAudits(Array.isArray(data.audits) ? data.audits : []);
        } catch (e) {
            setError(t('wr.load.failed'));
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => {
        loadAudits();
        // an audit runs in the background: the list is refreshed until nothing is pending
        const timer = setInterval(() => {
            loadAudits().then(() => {
                setAudits((prev) => {
                    if (prev.some((a) => a.status === 'PENDING')) return prev;
                    clearInterval(timer);
                    return prev;
                });
            });
        }, 5000);
        return () => clearInterval(timer);
    }, [loadAudits]);

    const runAudit = async () => {
        const trimmed = url.trim();
        if (!trimmed) return;
        setSubmitting(true);
        setError('');
        try {
            const res = await fetch('/api/war-room/audit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token()}` },
                body: JSON.stringify({ url: trimmed })
            });
            const data = await res.json();
            if (!data.success) {
                setError(data.error || t('wr.audit.failed'));
                return;
            }
            setUrl('');
            loadAudits();
        } catch (e: any) {
            setError(e?.message || t('wr.audit.failed'));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-[80vh] flex flex-col items-center justify-center p-4 relative overflow-hidden text-white">
            <UniverseBackground intensity={0.5} />
            <div className="absolute inset-0 bg-[radial-gradient(#ffffff03_1px,transparent_1px)] [background-size:20px_20px] pointer-events-none" />

            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.8 }}
                className="max-w-3xl w-full bg-[#0c0c0e]/80 border border-white/10 rounded-3xl p-8 md:p-10 relative z-10 space-y-8 backdrop-blur-2xl shadow-[0_0_80px_rgba(99,102,241,0.25)]"
            >
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-500 rounded-t-3xl" />

                <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
                        <Brain size={26} className="text-indigo-400" />
                    </div>
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight uppercase leading-tight">
                            {t('wr.command.room')}
                        </h1>
                        <p className="text-gray-400 text-sm mt-1">{t('wr.command.room.desc')}</p>
                    </div>
                </div>

                {/* the URL to audit — an empty form, no invented site */}
                <div className="space-y-3">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{t('wr.target.url')}</label>
                    <div className="flex flex-col sm:flex-row gap-3">
                        <div className="flex-1 flex items-center gap-2 px-4 rounded-xl bg-white/[0.03] border border-white/10 focus-within:border-indigo-500/50">
                            <Globe size={16} className="text-gray-500 shrink-0" />
                            <input
                                type="url"
                                value={url}
                                onChange={(e) => setUrl(e.target.value)}
                                placeholder="https://example.com"
                                className="w-full bg-transparent py-3 text-sm text-white placeholder-gray-600 outline-none"
                            />
                        </div>
                        <Button
                            onClick={runAudit}
                            disabled={submitting || !url.trim()}
                            className="h-12 px-6 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black uppercase tracking-widest rounded-xl transition-all border-none disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                        >
                            {submitting ? <Loader2 size={14} className="animate-spin" /> : null}
                            {t('wr.run.audit')}
                        </Button>
                    </div>
                    {error ? (
                        <p className="flex items-center gap-2 text-xs text-rose-400">
                            <AlertCircle size={13} /> {error}
                        </p>
                    ) : null}
                </div>

                {/* the audits of this user, exactly as the server returned them */}
                <div className="space-y-3 pt-4 border-t border-white/5">
                    <h2 className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{t('wr.audit.history')}</h2>
                    {loading ? (
                        <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 size={14} className="animate-spin" /> {t('wr.loading')}</p>
                    ) : audits.length === 0 ? (
                        <p className="text-sm text-gray-500">{t('wr.no.audits')}</p>
                    ) : (
                        <div className="space-y-2">
                            {audits.map((a) => (
                                <button
                                    key={a._id}
                                    onClick={() => setSelected(a)}
                                    className="w-full text-left p-4 rounded-xl bg-white/[0.02] border border-white/5 hover:border-indigo-500/30 transition-colors flex items-center justify-between gap-4"
                                >
                                    <span className="truncate text-sm text-gray-200">{a.url}</span>
                                    <span className="flex items-center gap-2 shrink-0">
                                        {a.status === 'PENDING' ? (
                                            <span className="flex items-center gap-1 text-[10px] font-black uppercase text-amber-400"><Loader2 size={11} className="animate-spin" /> {t('wr.status.pending')}</span>
                                        ) : a.status === 'COMPLETED' ? (
                                            <span className="flex items-center gap-1 text-[10px] font-black uppercase text-emerald-400">
                                                <CheckCircle2 size={11} /> {t('wr.status.completed')}{a.score == null ? '' : ` · ${a.score}`}
                                            </span>
                                        ) : (
                                            <span className="flex items-center gap-1 text-[10px] font-black uppercase text-rose-400"><AlertCircle size={11} /> {t('wr.status.failed')}</span>
                                        )}
                                    </span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* the audit that is open — its real content */}
                {selected ? (
                    <div className="space-y-4 pt-4 border-t border-white/5">
                        <div className="flex items-center justify-between gap-4">
                            <h2 className="text-sm font-black truncate">{selected.url}</h2>
                            <Button onClick={() => setSelected(null)} className="h-8 px-3 bg-white/5 hover:bg-white/10 text-white text-[10px] font-black uppercase tracking-widest rounded-lg border-none shrink-0">
                                {t('wr.close')}
                            </Button>
                        </div>

                        {selected.status === 'FAILED' ? (
                            <p className="flex items-start gap-2 text-xs text-rose-400">
                                <AlertCircle size={13} className="mt-0.5 shrink-0" />
                                {selected.failureReason || t('wr.audit.failed')}
                            </p>
                        ) : null}

                        {selected.status === 'PENDING' ? (
                            <p className="flex items-center gap-2 text-xs text-amber-400"><Loader2 size={13} className="animate-spin" /> {t('wr.status.pending')}</p>
                        ) : null}

                        {selected.pillars && Object.keys(selected.pillars).length > 0 ? (
                            <div className="space-y-2">
                                {Object.entries(selected.pillars).map(([key, value]: [string, any]) => (
                                    <div key={key} className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                                        <p className="text-[10px] font-black uppercase text-indigo-400">{key}</p>
                                        {value?.score != null ? <p className="text-sm text-white font-black">{value.score}</p> : null}
                                        {value?.details ? <p className="text-xs text-gray-400 mt-1">{value.details}</p> : null}
                                    </div>
                                ))}
                            </div>
                        ) : null}

                        {selected.competitors && selected.competitors.length > 0 ? (
                            <div className="space-y-2">
                                <p className="text-[10px] font-black uppercase text-gray-400">{t('wr.competitors')}</p>
                                {selected.competitors.map((c, i) => (
                                    <div key={`${c.name}-${i}`} className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                                        <p className="text-sm text-white font-black">{c.name}</p>
                                        {c.gap ? <p className="text-xs text-gray-400 mt-1">{c.gap}</p> : null}
                                        {c.attack_vector ? <p className="text-xs text-indigo-400 mt-1">{c.attack_vector}</p> : null}
                                    </div>
                                ))}
                            </div>
                        ) : null}

                        {selected.strategy ? (
                            <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                                <p className="text-[10px] font-black uppercase text-gray-400">{t('wr.strategy')}</p>
                                <p className="text-xs text-gray-300 mt-1 whitespace-pre-line">{selected.strategy}</p>
                            </div>
                        ) : null}
                    </div>
                ) : null}
            </motion.div>
        </div>
    );
}
