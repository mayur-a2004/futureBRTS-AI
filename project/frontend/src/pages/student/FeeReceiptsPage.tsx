// ── Fee Receipts & Ledger Redesign ──────────────────────────────────────────
// KPI summary cards, receipt ledger, and official printable receipt modal.
// (C) 2026 Future Builder ERP

import React, { useCallback, useEffect, useState, useRef } from 'react';
import {
  Coins, Loader2, RefreshCw, Printer, Download, Search,
  ArrowUpRight, ArrowDownRight, Wallet, Calendar, FileText,
  X, CheckCircle2, AlertCircle, School as SchoolIcon, ChevronRight
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { studentPortalApi, PortalFeeReceipt, PortalFees, PortalBranding } from '@/api/studentPortal.api';
import { fileSrc } from '@/utils/fileUrl';
import { useI18n } from '@/i18n';
import html2pdf from 'html2pdf.js';

export const FeeReceiptsPage: React.FC = () => {
  const { user } = useAuth() as any;
  const { t } = useI18n();
  const [receipts, setReceipts] = useState<PortalFeeReceipt[]>([]);
  const [feeStats, setFeeStats] = useState<PortalFees | null>(null);
  const [branding, setBranding] = useState<PortalBranding | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedReceipt, setSelectedReceipt] = useState<PortalFeeReceipt | null>(null);

  const receiptPrintRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [r, f, b] = await Promise.all([
        studentPortalApi.feeReceipts(),
        studentPortalApi.fees(),
        studentPortalApi.schoolBranding()
      ]);

      if (r.success) setReceipts(Array.isArray(r.data) ? r.data : []);
      if (f.success && Array.isArray(f.data) && f.data.length > 0) setFeeStats(f.data[0]);
      if (b.success) setBranding(b.data);

      if (!r.success && !f.success) {
        setError(r.message || f.message || t('student.feeReceipts.error'));
      }
    } catch (err: any) {
      setError(err.message || 'Connection error');
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  const filteredReceipts = receipts.filter(r =>
    (r.receiptNo || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (r.title || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleDownloadPDF = async () => {
    if (!receiptPrintRef.current || !selectedReceipt) return;
    const opt = {
      margin: 10,
      filename: `Receipt_${selectedReceipt.receiptNo}.pdf`,
      image: { type: 'jpeg' as const, quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'mm' as const, format: 'a4' as const, orientation: 'portrait' as const }
    };
    try {
      await html2pdf().set(opt).from(receiptPrintRef.current).save();
    } catch (e) { console.error(e); }
  };

  const statusTone = (s: string) => {
    const v = String(s || '').toUpperCase();
    if (v === 'PAID' || v === 'SUCCESS' || v === 'COMPLETED') return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
    if (v === 'PENDING' || v === 'UNPAID') return 'text-amber-400 bg-amber-500/10 border-amber-500/20';
    if (v === 'FAILED') return 'text-red-400 bg-red-500/10 border-red-500/20';
    return 'text-slate-400 bg-slate-500/10 border-slate-500/20';
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(val || 0);
  };

  const formatDate = (d: string | null) =>
    d ? new Date(d).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

  return (
    <div className="min-h-screen bg-[#05030a] text-white p-4 sm:p-8 font-inter relative overflow-x-hidden pb-28">
      {/* Background Glows */}
      <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-indigo-600/5 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-[400px] h-[400px] bg-emerald-600/5 rounded-full blur-[140px] pointer-events-none" />

      <div className="max-w-6xl mx-auto relative z-10 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-6">
          <div>
            <h1 className="text-2xl font-black italic uppercase tracking-tight text-white flex items-center gap-3">
              <span className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                <Coins size={24} />
              </span>
              {t('student.feeReceipts.title')}
            </h1>
            <p className="text-xs font-medium text-gray-500 mt-2 uppercase tracking-[0.2em]">{t('student.feeReceipts.subtitle')}</p>
          </div>
          <button
            onClick={() => void load()}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-gray-300 font-bold text-xs uppercase tracking-widest transition-all disabled:opacity-50"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
            Sync Records
          </button>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-6 rounded-[2rem] bg-white/[0.03] border border-white/5 relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
              <Wallet size={64} className="text-indigo-400" />
            </div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 mb-1">Total Fees</p>
            <h3 className="text-3xl font-black text-white">{loading ? '—' : formatCurrency(feeStats?.total || 0)}</h3>
            <div className="mt-4 flex items-center gap-2 text-[10px] font-bold text-gray-500">
               <span className="px-2 py-0.5 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">Academic Year 2026-27</span>
            </div>
          </div>

          <div className="p-6 rounded-[2rem] bg-white/[0.03] border border-white/5 relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
              <ArrowDownRight size={64} className="text-emerald-400" />
            </div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 mb-1">Paid Amount</p>
            <h3 className="text-3xl font-black text-emerald-400">{loading ? '—' : formatCurrency(feeStats?.paid || 0)}</h3>
            <div className="mt-4 flex items-center gap-2 text-[10px] font-bold text-emerald-500/60">
               <CheckCircle2 size={12} /> Verification complete
            </div>
          </div>

          <div className="p-6 rounded-[2rem] bg-white/[0.03] border border-white/5 relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
              <ArrowUpRight size={64} className="text-amber-400" />
            </div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 mb-1">Net Balance Due</p>
            <h3 className="text-3xl font-black text-amber-400">{loading ? '—' : formatCurrency(feeStats?.due || 0)}</h3>
            <div className="mt-4 flex items-center gap-2 text-[10px] font-bold text-amber-500/60">
               <AlertCircle size={12} /> Action required if &gt; 0
            </div>
          </div>
        </div>

        {/* Ledger Section */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h2 className="text-sm font-black uppercase tracking-widest text-white/40 flex items-center gap-2">
              Receipt Ledger <span className="px-2 py-0.5 rounded-lg bg-white/5 text-white/60 text-[10px]">{filteredReceipts.length}</span>
            </h2>
            <div className="relative group max-w-sm w-full">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within:text-indigo-400 transition-colors" size={16} />
              <input
                type="text"
                placeholder="Search Receipt ID or Title..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-12 pr-4 py-3 rounded-2xl bg-white/[0.03] border border-white/5 focus:outline-none focus:border-indigo-500/50 focus:bg-white/[0.05] transition-all text-sm font-medium placeholder:text-gray-600"
              />
            </div>
          </div>

          <div className="rounded-[2rem] border border-white/5 bg-white/[0.02] overflow-hidden shadow-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/5 bg-white/[0.01]">
                    <th className="px-6 py-4 text-[10px] font-black uppercase tracking-[0.2em] text-gray-500">Receipt #</th>
                    <th className="px-6 py-4 text-[10px] font-black uppercase tracking-[0.2em] text-gray-500">Item Description</th>
                    <th className="px-6 py-4 text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 text-right">Amount</th>
                    <th className="px-6 py-4 text-[10px] font-black uppercase tracking-[0.2em] text-gray-500">Date</th>
                    <th className="px-6 py-4 text-[10px] font-black uppercase tracking-[0.2em] text-gray-500">Mode</th>
                    <th className="px-6 py-4 text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 text-center">Status</th>
                    <th className="px-6 py-4"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {loading ? (
                    Array(5).fill(0).map((_, i) => (
                      <tr key={i}>
                        <td colSpan={7} className="px-6 py-4"><div className="h-6 bg-white/5 rounded-lg animate-pulse" /></td>
                      </tr>
                    ))
                  ) : filteredReceipts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-20 text-center">
                         <div className="max-w-xs mx-auto space-y-2 opacity-30">
                            <FileText size={48} className="mx-auto text-gray-500" />
                            <p className="text-xs font-black uppercase tracking-widest">{t('student.feeReceipts.noData')}</p>
                            <p className="text-[10px] font-medium">{t('student.feeReceipts.empty')}</p>
                         </div>
                      </td>
                    </tr>
                  ) : (
                    filteredReceipts.map((r) => (
                      <tr key={r.receiptNo} className="hover:bg-white/[0.03] transition-colors group cursor-pointer" onClick={() => setSelectedReceipt(r)}>
                        <td className="px-6 py-4 text-xs font-black text-indigo-400 font-mono tracking-tighter">
                          {r.receiptNo || '—'}
                        </td>
                        <td className="px-6 py-4 text-sm font-bold text-white max-w-[200px] truncate">
                          {r.title || '—'}
                        </td>
                        <td className="px-6 py-4 text-sm font-black text-right text-white tabular-nums">
                          {formatCurrency(r.amount)}
                        </td>
                        <td className="px-6 py-4 text-xs font-medium text-gray-400">
                          {formatDate(r.paidDate)}
                        </td>
                        <td className="px-6 py-4">
                           <span className="px-3 py-1 rounded-lg bg-white/5 border border-white/5 text-[10px] font-black uppercase tracking-wider text-gray-300">
                              {r.mode || 'N/A'}
                           </span>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span className={`inline-flex px-3 py-1 rounded-full border text-[10px] font-black uppercase tracking-widest ${statusTone(r.status)}`}>
                            {r.status || '—'}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                           <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400 group-hover:bg-indigo-500 group-hover:text-white transition-all">
                              <ChevronRight size={16} />
                           </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Official Receipt Modal */}
        {selectedReceipt && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-xl p-4 overflow-y-auto">
            <div className="max-w-2xl w-full my-auto animate-in zoom-in-95 duration-200">
               {/* Modal Header */}
               <div className="flex items-center justify-between gap-4 mb-4">
                  <h3 className="text-lg font-black uppercase tracking-[0.2em] text-white">Digital Receipt</h3>
                  <div className="flex items-center gap-2">
                    <button onClick={handleDownloadPDF} className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-gray-300 hover:text-white transition-colors">
                      <Download size={18} />
                    </button>
                    <button onClick={() => window.print()} className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-gray-300 hover:text-white transition-colors">
                      <Printer size={18} />
                    </button>
                    <button onClick={() => setSelectedReceipt(null)} className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-gray-300 hover:text-white transition-colors">
                      <X size={18} />
                    </button>
                  </div>
               </div>

               {/* Receipt Layout (Printable) */}
               <div ref={receiptPrintRef} className="bg-white rounded-[2rem] text-[#0f172a] overflow-hidden shadow-2xl relative">
                  {/* Decorative Elements */}
                  <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-50 rounded-bl-[100%] opacity-50" />

                  {/* Receipt Header */}
                  <div className="p-10 border-b-2 border-dashed border-gray-100 flex justify-between items-start">
                     <div className="flex items-center gap-4">
                        <div className="w-16 h-16 bg-[#0f172a] rounded-2xl flex items-center justify-center p-2">
                           {branding?.logoUrl ? (
                             <img src={fileSrc(branding.logoUrl)} className="w-full h-full object-contain" />
                           ) : <SchoolIcon className="text-white w-8 h-8" />}
                        </div>
                        <div>
                           <h2 className="text-xl font-black uppercase tracking-tight leading-tight">{branding?.name || user.schoolName}</h2>
                           <p className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400 mt-1">{branding?.address || user.city}</p>
                        </div>
                     </div>
                     <div className="text-right">
                        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400 mb-1">Receipt ID</p>
                        <h4 className="text-lg font-black font-mono tracking-tighter text-indigo-600">{selectedReceipt.receiptNo}</h4>
                     </div>
                  </div>

                  {/* Receipt Details */}
                  <div className="p-10 space-y-8">
                     <div className="grid grid-cols-2 gap-8">
                        <div>
                           <p className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400 mb-1">Payee Name</p>
                           <p className="text-lg font-black uppercase tracking-tight">{selectedReceipt.studentName || user.name}</p>
                        </div>
                        <div className="text-right">
                           <p className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400 mb-1">Payment Date</p>
                           <p className="text-lg font-black uppercase tracking-tight font-mono">{formatDate(selectedReceipt.paidDate)}</p>
                        </div>
                     </div>

                     <div className="rounded-2xl border-2 border-gray-50 p-6 bg-gray-50/30">
                        <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-4">
                           <span className="text-xs font-black uppercase tracking-widest text-gray-500">Description</span>
                           <span className="text-xs font-black uppercase tracking-widest text-gray-500">Amount</span>
                        </div>
                        <div className="flex items-center justify-between mb-2">
                           <span className="text-sm font-bold">{selectedReceipt.title}</span>
                           <span className="text-sm font-black tabular-nums">{formatCurrency(selectedReceipt.amount)}</span>
                        </div>
                        <div className="flex items-center justify-between pt-4 mt-4 border-t-2 border-gray-100">
                           <span className="text-base font-black uppercase tracking-widest">Total Received</span>
                           <span className="text-2xl font-black text-indigo-600 tabular-nums">{formatCurrency(selectedReceipt.amount)}</span>
                        </div>
                     </div>

                     <div className="grid grid-cols-2 gap-10 items-end">
                        <div className="space-y-4">
                           <div>
                              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400 mb-1">Payment Mode</p>
                              <span className="inline-block px-3 py-1 rounded-lg bg-indigo-50 text-indigo-600 text-[10px] font-black uppercase tracking-widest">
                                 {selectedReceipt.mode || 'ONLINE'}
                              </span>
                           </div>
                           <div className="text-[9px] font-medium text-gray-400 leading-relaxed italic">
                              Disclaimer: This is a computer generated electronic receipt and does not require a physical signature. The payment is subject to realization.
                           </div>
                        </div>
                        <div className="text-center space-y-2">
                           <div className="h-16 flex items-center justify-center">
                              {branding?.schoolStampUrl && (
                                <img src={fileSrc(branding.schoolStampUrl)} className="h-full object-contain grayscale opacity-20" />
                              )}
                           </div>
                           <p className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400 border-t border-gray-100 pt-2">School Accountant Official</p>
                        </div>
                     </div>
                  </div>

                  {/* Anti-Counterfeit Strip */}
                  <div className="h-4 bg-gradient-to-r from-indigo-500 via-purple-600 to-indigo-500" />
               </div>
            </div>
          </div>
        )}

        {error && !loading && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-6 text-center">
            <p className="text-sm font-bold text-rose-400 mb-2">{error}</p>
            <button onClick={() => void load()} className="text-[10px] font-black uppercase tracking-widest text-white/40 hover:text-white transition-colors">
              Retry Sync
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default FeeReceiptsPage;
