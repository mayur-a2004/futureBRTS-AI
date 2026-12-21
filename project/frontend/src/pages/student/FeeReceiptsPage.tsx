// ── Fee Receipts ────────────────────────────────────────────────────────────
// Lists the fee receipts of the signed-in student from the ERP
// (GET /api/v1/student-portal/fee-receipts). Empty state: "No fee receipts".

import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Coins, Loader2, RefreshCw } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { studentPortalApi, PortalFeeReceipt } from '@/api/studentPortal.api';
import { useI18n } from '@/i18n';

const statusTone = (s: string) => {
  const v = String(s || '').toUpperCase();
  if (v === 'PAID' || v === 'SUCCESS' || v === 'COMPLETED') return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30';
  if (v === 'PENDING' || v === 'UNPAID') return 'text-amber-400 bg-amber-500/10 border-amber-500/30';
  if (v === 'FAILED') return 'text-red-400 bg-red-500/10 border-red-500/30';
  return 'text-slate-400 bg-slate-500/10 border-slate-500/30';
};

export const FeeReceiptsPage: React.FC = () => {
  const { t } = useI18n();
  const [receipts, setReceipts] = useState<PortalFeeReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const r = await studentPortalApi.feeReceipts();
    if (!r.success) {
      setError(r.message || t('student.feeReceipts.error'));
    } else {
      setReceipts(Array.isArray(r.data) ? r.data : []);
    }
    setLoading(false);
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  const dateLabel = (d: string | null) => (d ? new Date(d).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

  return (
    <section className="min-h-screen bg-gray-950 text-gray-100 px-4 py-6 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-3 mb-1">
          <div>
            <h1 className="text-lg font-black text-white flex items-center gap-2">
              <Coins className="w-5 h-5 text-indigo-400" /> {t('student.feeReceipts.title')}
            </h1>
            <p className="text-[11px] text-gray-500">{t('student.feeReceipts.subtitle')}</p>
          </div>
          <button
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-700 px-3 py-2 text-xs font-bold text-gray-300 hover:bg-gray-800 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {error ? (
          <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="rounded-xl border border-gray-800 bg-gray-900/50 shadow-xl overflow-hidden">
          {receipts.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-xs font-black text-gray-400">{t('student.feeReceipts.noData')}</p>
              <p className="text-[10px] text-gray-600 mt-1">{t('student.feeReceipts.empty')}</p>
            </div>
          ) : (
            <table className="w-full text-left text-xs divide-y divide-gray-800">
              <thead className="bg-gray-900/40">
                <tr>
                  <th className="px-5 py-3 text-[10px] font-black uppercase text-gray-400">{t('student.feeReceipts.receiptNo')}</th>
                  <th className="px-5 py-3 text-[10px] font-black uppercase text-gray-400">{t('student.feeReceipts.studentName')}</th>
                  <th className="px-5 py-3 text-[10px] font-black uppercase text-gray-400">{t('student.feeReceipts.title')}</th>
                  <th className="px-5 py-3 text-[10px] font-black uppercase text-gray-400 text-right">{t('student.feeReceipts.amount')}</th>
                  <th className="px-5 py-3 text-[10px] font-black uppercase text-gray-400">{t('student.feeReceipts.paidDate')}</th>
                  <th className="px-5 py-3 text-[10px] font-black uppercase text-gray-400">{t('student.feeReceipts.mode')}</th>
                  <th className="px-5 py-3 text-[10px] font-black uppercase text-gray-400">{t('student.feeReceipts.status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {receipts.map((r) => (
                  <tr key={r.receiptNo} className="hover:bg-gray-800/30">
                    <td className="px-5 py-3 text-gray-300 font-mono">{r.receiptNo || '—'}</td>
                    <td className="px-5 py-3 text-gray-200">{r.studentName || '—'}</td>
                    <td className="px-5 py-3 text-gray-200 truncate max-w-[34ch]}">{r.title || '—'}</td>
                    <td className="px-5 py-3 text-gray-200 font-mono text-right">{Number(r.amount || 0).toLocaleString()}</td>
                    <td className="px-5 py-3 text-gray-300">{dateLabel(r.paidDate || null)}</td>
                    <td className="px-5 py-3 text-gray-300 text-capitalize">{r.mode || '—'}</td>
                    <td className="px-5 py-3">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-black ${statusTone(r.status)}`}>
                        {r.status || '—'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
};

export default FeeReceiptsPage;
