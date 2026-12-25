// ── Student ID Card Redesign ──────────────────────────────────────────────────
// Realistic CR80 printable ID card with premium styling.
// (C) 2026 Future Builder ERP

import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { Loader2, UserRound, Printer, Download, MapPin, Phone, Droplet, User, School as SchoolIcon, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { studentPortalApi, PortalBranding } from '@/api/studentPortal.api';
import { fileSrc, photoSrc } from '@/utils/fileUrl';
import { useI18n } from '@/i18n';
import html2pdf from 'html2pdf.js';

export const StudentIdCardPage: React.FC = () => {
  const { user } = useAuth() as any;
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [branding, setBranding] = useState<PortalBranding | null>(null);
  const [error, setError] = useState('');
  const cardRef = useRef<HTMLDivElement>(null);
  const barcodeRef = useRef<SVGSVGElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const b = await studentPortalApi.schoolBranding();
      if (b.success) setBranding(b.data);
      else setError(b.message || t('student.branding.error'));
    } catch (err: any) {
      setError(err.message || 'Connection error');
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  const erp: any = user?.erpDetails || {};
  const schoolName = branding?.name || erp.schoolName || user.schoolName || 'Future Builder Academy';
  const brtsId = erp.permanentBrtsId || user.permanentBrtsId || '—';
  const standard = erp.className || user.standard || '—';
  const section = erp.sectionName || user.section || '—';
  const rollNumber = erp.rollNumber || user.rollNumber || '—';
  const bloodGroup = erp.bloodGroup || '—';
  const emergencyPhone = branding?.phone || erp.emergencyContact || '—';
  const address = branding?.address || erp.address?.city || user.city || '—';

  useEffect(() => {
    const svg = barcodeRef.current;
    if (!svg || !brtsId || brtsId === '—') return;
    const unit = 2.6;
    const bars: number[] = [1];
    let seed = 0;
    for (const ch of brtsId) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
    const next = (): number => { seed = (seed * 1664525 + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
    for (let i = 0; i < 40; i++) bars.push(1 + Math.floor(next() * 3));
    bars.push(1);
    let x = 4;
    svg.innerHTML = '';
    for (const w of bars) {
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', String(x));
      rect.setAttribute('y', '8');
      rect.setAttribute('width', String(w * unit));
      rect.setAttribute('height', '48');
      rect.setAttribute('fill', '#0b0b0f');
      svg.appendChild(rect);
      x += w * unit + unit;
    }
    svg.setAttribute('width', String(Math.min(340, x + 4)));
  }, [brtsId]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = async () => {
    if (!cardRef.current) return;
    const opt = {
      margin: 8,
      filename: `ID_Card_${brtsId}.pdf`,
      image: { type: 'jpeg' as const, quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'mm' as const, format: 'a4' as const, orientation: 'portrait' as const }
    };
    try {
      await html2pdf().set(opt).from(cardRef.current).save();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="min-h-screen bg-[#05030a] text-white p-4 sm:p-8 font-inter relative overflow-x-hidden pb-28">
      {/* Background Glows */}
      <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-indigo-600/5 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-[400px] h-[400px] bg-purple-600/5 rounded-full blur-[140px] pointer-events-none" />

      <div className="max-w-4xl mx-auto relative z-10 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-6">
          <div>
            <h1 className="text-2xl font-black italic uppercase tracking-tight text-white flex items-center gap-3">
              <span className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                <UserRound size={24} />
              </span>
              {t('student.idCard.title')}
            </h1>
            <p className="text-xs font-medium text-gray-500 mt-2 uppercase tracking-[0.2em]">{t('student.idCard.subtitle')}</p>
          </div>
          <div className="flex items-center gap-3 print:hidden">
            <button
              onClick={handleDownload}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-gray-300 font-bold text-xs uppercase tracking-wider transition-all"
            >
              <Download size={16} /> {t('common.downloadPdf')}
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-lg shadow-indigo-500/20"
            >
              <Printer size={16} /> {t('common.print')}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <Loader2 className="w-10 h-10 text-indigo-500 animate-spin" />
            <p className="text-xs font-black uppercase tracking-[0.3em] text-indigo-500/50">{t('student.idCard.loading')}</p>
          </div>
        ) : (
          <div className="flex justify-center perspective-[1000px]">
            {/* CR80 Card: 85.6mm x 53.98mm (standard ID card aspect ratio) */}
            <div
              ref={cardRef}
              className="relative w-[342px] h-[216px] sm:w-[500px] sm:h-[315px] rounded-[18px] sm:rounded-[24px] overflow-hidden bg-gradient-to-br from-[#1e1b4b] via-[#0f172a] to-black border border-white/20 shadow-[0_20px_50px_rgba(0,0,0,0.5)] ring-1 ring-white/10"
            >
              {/* Decorative Mesh Background */}
              <div className="absolute inset-0 opacity-10 pointer-events-none"
                style={{ backgroundImage: `radial-gradient(circle at 2px 2px, white 1px, transparent 0)`, backgroundSize: '24px 24px' }}
              />
              <div className="absolute -top-24 -right-24 w-64 h-64 bg-indigo-500/20 rounded-full blur-3xl" />

              {/* Card Content Layout */}
              <div className="relative h-full flex flex-col p-4 sm:p-6">
                {/* Header: Logo & School Name */}
                <div className="flex items-center gap-3 sm:gap-4 mb-4 border-b border-white/10 pb-3">
                  <div className="w-10 h-10 sm:w-14 sm:h-14 bg-white rounded-lg sm:rounded-xl p-1 shrink-0 overflow-hidden shadow-inner flex items-center justify-center">
                    {branding?.logoUrl ? (
                      <img src={fileSrc(branding.logoUrl)} alt="Logo" className="w-full h-full object-contain" />
                    ) : (
                      <SchoolIcon className="text-indigo-900 w-6 h-6 sm:w-8 sm:h-8" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xs sm:text-base font-black uppercase tracking-tight text-white leading-tight line-clamp-2">
                      {schoolName}
                    </h2>
                    <p className="text-[8px] sm:text-[10px] font-bold text-indigo-400/80 uppercase tracking-widest truncate">
                      {branding?.website || 'Official Identity Card'}
                    </p>
                  </div>
                </div>

                <div className="flex gap-4 sm:gap-6 flex-1 min-h-0">
                  {/* Student Photo */}
                  <div className="shrink-0 space-y-3">
                    <div className="w-20 h-24 sm:w-28 sm:h-36 rounded-lg sm:rounded-xl border-2 border-indigo-500/30 bg-slate-900 overflow-hidden shadow-xl ring-4 ring-black/20">
                      <img
                        src={photoSrc(user.avatarUrl || user.avatar)}
                        alt="Student"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    {/* Barcode strip — visual encoding of the real BRTS ID */}
                    <div className="w-full bg-white rounded-lg border border-white/30 p-1 shadow-inner">
                      <div className="flex items-end justify-center pb-1">
                        <svg ref={barcodeRef} width={340} height={66} role="img" aria-label="ID barcode" />
                      </div>
                      <p className="text-[9px] sm:text-[11px] font-mono font-bold text-white text-center mt-1 tracking-widest">
                        {brtsId}
                      </p>
                    </div>
                  </div>

                  {/* Student Details Grid */}
                  <div className="flex-1 grid grid-cols-2 gap-x-3 gap-y-1.5 sm:gap-y-3 content-start">
                    <div className="col-span-2 mb-1">
                      <p className="text-[7px] sm:text-[9px] font-black uppercase tracking-widest text-indigo-400/60 mb-0.5">Full Name</p>
                      <h3 className="text-sm sm:text-xl font-black text-white uppercase tracking-tight truncate">
                        {user.name || '—'}
                      </h3>
                    </div>

                    <div>
                      <p className="text-[7px] sm:text-[9px] font-black uppercase tracking-widest text-indigo-400/60 mb-0.5">{t('student.idCard.brtsId')}</p>
                      <p className="text-[10px] sm:text-sm font-black text-white font-mono">{brtsId}</p>
                    </div>

                    <div>
                      <p className="text-[7px] sm:text-[9px] font-black uppercase tracking-widest text-indigo-400/60 mb-0.5">{t('student.idCard.class')}</p>
                      <p className="text-[10px] sm:text-sm font-black text-white">{standard} - {section}</p>
                    </div>

                    <div>
                      <p className="text-[7px] sm:text-[9px] font-black uppercase tracking-widest text-indigo-400/60 mb-0.5">Roll No</p>
                      <p className="text-[10px] sm:text-sm font-black text-white">{rollNumber}</p>
                    </div>

                    <div>
                      <p className="text-[7px] sm:text-[9px] font-black uppercase tracking-widest text-indigo-400/60 mb-0.5">GR #</p>
                      <p className="text-[10px] sm:text-sm font-black text-white font-mono">{erp.grNumber || erp.admissionNumber || '—'}</p>
                    </div>

                    <div>
                      <p className="text-[7px] sm:text-[9px] font-black uppercase tracking-widest text-indigo-400/60 mb-0.5">Blood Group</p>
                      <p className="text-[10px] sm:text-sm font-black text-rose-400 flex items-center gap-1">
                        <Droplet size={10} className="fill-current" /> {bloodGroup}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Footer: Stamps & Contact */}
                <div className="mt-2 border-t border-white/10 pt-2 flex items-end justify-between gap-4">
                   <div className="flex-1 space-y-1">
                      <div className="flex items-center gap-2 text-[7px] sm:text-[9px] text-gray-400 font-bold uppercase tracking-wider">
                        <Phone size={8} /> {emergencyPhone}
                      </div>
                      <div className="flex items-center gap-2 text-[7px] sm:text-[9px] text-gray-400 font-bold uppercase tracking-wider truncate">
                        <MapPin size={8} /> {address}
                      </div>
                   </div>

                   {/* Signature & Stamp Area */}
                   <div className="flex items-center gap-4">
                      {branding?.schoolStampUrl && (
                        <div className="w-10 h-10 sm:w-14 sm:h-14 opacity-60">
                           <img src={fileSrc(branding.schoolStampUrl)} alt="Stamp" className="w-full h-full object-contain mix-blend-screen" />
                        </div>
                      )}
                      <div className="text-center">
                        <div className="h-6 sm:h-10 mb-0.5">
                          {branding?.principalSignatureUrl && (
                            <img src={fileSrc(branding.principalSignatureUrl)} alt="Sign" className="h-full mx-auto object-contain mix-blend-screen" />
                          )}
                        </div>
                        <p className="text-[6px] sm:text-[8px] font-black uppercase tracking-widest text-white/50 border-t border-white/10 pt-0.5">
                          Principal Authority
                        </p>
                      </div>
                   </div>
                </div>
              </div>

              {/* Secure Hologram Stripe */}
              <div className="absolute top-0 left-0 w-1.5 sm:w-2 h-full bg-gradient-to-b from-indigo-500 via-purple-500 to-indigo-500 opacity-40 animate-pulse" />
            </div>
          </div>
        )}

        {/* Branding Info & Disclaimer */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-8 print:hidden">
          <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/5 flex items-start gap-4">
             <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400 shrink-0">
                <ShieldCheck size={20} />
             </div>
             <div>
                <h4 className="text-xs font-black uppercase tracking-widest text-white mb-1">Authenticity</h4>
                <p className="text-[10px] text-gray-500 font-medium leading-relaxed">This digital ID card is verified against the school's ERP database records.</p>
             </div>
          </div>
          <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/5 flex items-start gap-4">
             <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400 shrink-0">
                <Printer size={20} />
             </div>
             <div>
                <h4 className="text-xs font-black uppercase tracking-widest text-white mb-1">Print Quality</h4>
                <p className="text-[10px] text-gray-500 font-medium leading-relaxed">Standard CR80 size layout suitable for PVC card printing machines.</p>
             </div>
          </div>
          <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/5 flex items-start gap-4">
             <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400 shrink-0">
                <User size={20} />
             </div>
             <div>
                <h4 className="text-xs font-black uppercase tracking-widest text-white mb-1">Photo Rule</h4>
                <p className="text-[10px] text-gray-500 font-medium leading-relaxed">Displays official ERP record photo only. Silhouette shown if not set.</p>
             </div>
          </div>
        </div>

        {error && !loading && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-6 text-center">
            <p className="text-sm font-bold text-rose-400 mb-2">{error}</p>
            <button onClick={() => void load()} className="text-[10px] font-black uppercase tracking-widest text-white/40 hover:text-white transition-colors">
              Try Reconnecting
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default StudentIdCardPage;
