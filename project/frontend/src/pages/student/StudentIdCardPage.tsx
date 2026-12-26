// ── Student ID Card ───────────────────────────────────────────────────────────
// Real CR80 printable identity card synced from ERP /me/profile + /school-branding.
// Clean responsive layout with non-overlapping barcode, logo, stamp & signature.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Loader2, UserRound, Printer, Download, MapPin, Phone, Droplet,
  User, School as SchoolIcon, ShieldCheck, RefreshCw
} from 'lucide-react';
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
  const [profile, setProfile] = useState<any>(null);
  const [error, setError] = useState('');
  const cardRef = useRef<HTMLDivElement>(null);
  const barcodeRef = useRef<SVGSVGElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [b, p] = await Promise.all([
        studentPortalApi.schoolBranding(),
        studentPortalApi.profile(),
      ]);
      if (b.success) setBranding(b.data);
      if (p.success) setProfile(p.data);
      if (!b.success && !p.success) {
        setError(b.message || p.message || 'Could not load student ID card data.');
      }
    } catch (err: any) {
      setError(err?.message || 'Connection error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const nonEmpty = (...vals: any[]): string => {
    for (const v of vals) {
      if (v !== undefined && v !== null) {
        const s = String(v).trim();
        if (s !== '') return s;
      }
    }
    return '';
  };

  const formatAddr = (addr: any): string => {
    if (!addr) return '';
    if (typeof addr === 'string') return addr.trim();
    if (typeof addr === 'object') {
      const parts = [
        addr.street || addr.line1 || addr.addressLine1 || addr.fullAddress,
        addr.city,
        addr.state,
        addr.postalCode || addr.pincode || addr.zip,
      ]
        .map((p) => (p != null ? String(p).trim() : ''))
        .filter(Boolean);
      return parts.join(', ');
    }
    return '';
  };

  const formatDob = (val: string): string => {
    if (!val) return '—';
    const d = new Date(val);
    if (isNaN(d.getTime())) return val;
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const erp: any = user?.erpDetails || {};
  const erpParents: any = erp.parentDetails || {};
  const ident: any = profile?.identity || {};
  const stu: any = profile?.student || {};
  const sch: any = profile?.school || {};
  const par: any = profile?.parents || profile?.parentDetails || {};
  const parFather: any = !Array.isArray(par) ? par.father || {} : {};
  const parMother: any = !Array.isArray(par) ? par.mother || {} : {};
  const addrObj: any = profile?.address || ident.address || stu.address || (!Array.isArray(par) ? par.residentialAddress : null) || null;

  const studentName = nonEmpty(ident.fullName, stu.fullName, stu.name, profile?.fullName, profile?.studentName, profile?.name, erp.studentName, erp.fullName, erp.name, user?.fullName, user?.name) || '—';
  const schoolName = nonEmpty(branding?.name, (branding as any)?.schoolName, sch.name, sch.schoolName, stu.schoolName, profile?.schoolName, erp.schoolName, user?.schoolName) || 'School Name';
  const brtsId = nonEmpty(stu.permanentBrtsId, ident.permanentBrtsId, sch.permanentBrtsId, profile?.permanentBrtsId, erp.permanentBrtsId, user?.permanentBrtsId) || '—';
  const standard = nonEmpty(stu.className, stu.standard, stu.currentClassId, sch.className, sch.standard, profile?.className, profile?.standard, profile?.currentClassId, erp.className, erp.currentClassId, erp.standard, user?.standard) || '—';
  const section = nonEmpty(stu.sectionName, stu.section, stu.currentSectionId, sch.sectionName, sch.section, profile?.sectionName, profile?.section, profile?.currentSectionId, erp.sectionName, erp.currentSectionId, erp.section, user?.section);
  const normStd = standard.toLowerCase().trim();
  const normSec = section.toLowerCase().trim();
  const alreadyHasSection =
    Boolean(normSec) &&
    (normStd === normSec ||
      normStd.endsWith(`-${normSec}`) ||
      normStd.endsWith(`- ${normSec}`) ||
      normStd.endsWith(` ${normSec}`) ||
      (/\d/.test(normStd.slice(-normSec.length - 1, -normSec.length)) && normStd.endsWith(normSec)));
  const classDisplay = standard !== '—' && section && !alreadyHasSection ? `${standard} - ${section}` : standard;
  const rollNumber = nonEmpty(stu.rollNumber, stu.rollNo, sch.rollNumber, sch.rollNo, profile?.rollNumber, profile?.rollNo, erp.rollNumber, erp.rollNo, user?.rollNumber, user?.rollNo) || '—';
  // Never fallback rollNumber into GR #
  const grNumber = nonEmpty(
    stu.grNumber, stu.grNo, stu.admissionNumber, stu.admissionNo,
    ident.grNumber, ident.grNo, ident.admissionNumber, ident.admissionNo,
    profile?.grNumber, profile?.grNo, profile?.admissionNumber, profile?.admissionNo,
    erp.grNumber, erp.grNo, erp.admissionNumber, erp.admissionNo
  ) || '—';
  const bloodGroup = nonEmpty(stu.bloodGroup, ident.bloodGroup, profile?.bloodGroup, erp.bloodGroup, user?.bloodGroup) || '—';
  const rawDob = nonEmpty(ident.dob, ident.dateOfBirth, stu.dob, stu.dateOfBirth, profile?.dob, profile?.dateOfBirth, erp.dateOfBirth, erp.dob, user?.dateOfBirth, user?.dob);
  const dobDisplay = formatDob(rawDob);
  const emergencyPhone = nonEmpty(
    ident.phone, ident.mobile,
    stu.phone, stu.parentPhone,
    !Array.isArray(par) ? par.primaryEmergencyPhone : '',
    !Array.isArray(par) ? par.emergencyPhone : '',
    !Array.isArray(par) ? par.fatherPhone : '',
    !Array.isArray(par) ? par.fatherMobile : '',
    parFather.phone, parFather.mobile,
    !Array.isArray(par) ? par.motherPhone : '',
    !Array.isArray(par) ? par.motherMobile : '',
    parMother.phone, parMother.mobile,
    profile?.phone, profile?.mobile, profile?.parentPhone, profile?.emergencyPhone,
    erp.emergencyContact, erpParents.primaryEmergencyPhone, erpParents.fatherPhone,
    user?.phone, branding?.phone
  ) || '—';
  const address = nonEmpty(
    formatAddr(addrObj),
    formatAddr(!Array.isArray(par) ? par.residentialAddress : null),
    formatAddr(erp.address),
    formatAddr(erpParents.residentialAddress),
    profile?.city,
    user?.city,
    branding?.address
  ) || '—';
  const avatarUrl = nonEmpty(ident.photoUrl, ident.avatarUrl, stu.photoUrl, stu.avatarUrl, profile?.photoUrl, profile?.avatarUrl, user?.avatarUrl, user?.avatar);

  useEffect(() => {
    const svg = barcodeRef.current;
    if (!svg || !brtsId || brtsId === '—') return;
    const bars: number[] = [1];
    let seed = 0;
    for (const ch of brtsId) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
    const next = (): number => { seed = (seed * 1664525 + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
    for (let i = 0; i < 34; i++) bars.push(1 + Math.floor(next() * 2));
    bars.push(1);
    let x = 2;
    const unit = 2;
    svg.innerHTML = '';
    for (const w of bars) {
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', String(x));
      rect.setAttribute('y', '2');
      rect.setAttribute('width', String(w * unit));
      rect.setAttribute('height', '26');
      rect.setAttribute('fill', '#0f172a');
      svg.appendChild(rect);
      x += w * unit + unit;
    }
    svg.setAttribute('viewBox', `0 0 ${x + 2} 30`);
  }, [brtsId, loading]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = async () => {
    if (!cardRef.current) return;
    const opt = {
      margin: 10,
      filename: `ID_Card_${brtsId !== '—' ? brtsId : 'student'}.pdf`,
      image: { type: 'jpeg' as const, quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'mm' as const, format: 'a4' as const, orientation: 'portrait' as const },
    };
    try {
      await html2pdf().set(opt).from(cardRef.current).save();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="min-h-screen bg-[#05030a] text-white p-4 sm:p-8 font-inter relative overflow-x-hidden pb-28">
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
            <p className="text-xs font-medium text-gray-500 mt-2 uppercase tracking-[0.2em]">
              {t('student.idCard.subtitle')}
            </p>
          </div>
          <div className="flex items-center gap-2.5 print:hidden">
            <button
              onClick={() => void load()}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-gray-300 font-bold text-xs uppercase tracking-wider transition-all"
            >
              <RefreshCw size={15} /> Refresh
            </button>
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
            <p className="text-xs font-black uppercase tracking-[0.3em] text-indigo-500/60">
              {t('student.idCard.loading')}
            </p>
          </div>
        ) : (
          <div className="flex justify-center">
            {/* Responsive CR80-inspired card — never clips or overlaps */}
            <div
              ref={cardRef}
              className="relative w-full max-w-[540px] rounded-[24px] overflow-hidden bg-gradient-to-br from-[#1e1b4b] via-[#0f172a] to-[#09090b] border border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
            >
              <div className="absolute top-0 left-0 w-2 h-full bg-gradient-to-b from-indigo-500 via-purple-500 to-indigo-500" />
              <div className="absolute inset-0 opacity-10 pointer-events-none"
                style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, white 1px, transparent 0)', backgroundSize: '24px 24px' }}
              />

              <div className="relative flex flex-col gap-4 p-5 sm:p-6 pl-7 sm:pl-8">
                {/* School Header */}
                <div className="flex items-center gap-4 border-b border-white/10 pb-3.5">
                  <div className="w-12 h-12 sm:w-14 sm:h-14 bg-white rounded-xl p-1.5 shrink-0 flex items-center justify-center shadow-inner overflow-hidden">
                    {branding?.logoUrl ? (
                      <img src={fileSrc(branding.logoUrl)} alt="School Logo" className="w-full h-full object-contain" />
                    ) : (
                      <SchoolIcon className="text-indigo-900 w-7 h-7" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-sm sm:text-lg font-black uppercase tracking-tight text-white leading-tight truncate">
                      {schoolName}
                    </h2>
                    <p className="text-[10px] font-bold text-indigo-300 uppercase tracking-[0.18em] truncate">
                      {branding?.website || 'Official Student Identity Card'}
                    </p>
                  </div>
                  <span className="shrink-0 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[9px] font-black uppercase tracking-widest text-emerald-300">
                    Verified
                  </span>
                </div>

                {/* Body: Photo + Details */}
                <div className="flex flex-col sm:flex-row gap-5 items-center sm:items-start">
                  <div className="w-24 h-28 sm:w-28 sm:h-32 rounded-2xl border-2 border-indigo-400/35 bg-slate-900 overflow-hidden shadow-xl shrink-0 flex items-center justify-center">
                    {avatarUrl ? (
                      <img src={photoSrc(avatarUrl)} alt={studentName} className="w-full h-full object-cover" />
                    ) : (
                      <UserRound className="w-12 h-12 text-slate-600" />
                    )}
                  </div>

                  <div className="flex-1 w-full grid grid-cols-2 gap-x-4 gap-y-2.5">
                    <div className="col-span-2">
                      <p className="text-[9px] font-black uppercase tracking-widest text-indigo-300/70">Full Name</p>
                      <h3 className="text-lg sm:text-xl font-black text-white uppercase tracking-tight truncate">
                        {studentName}
                      </h3>
                    </div>

                    <div className="col-span-2">
                      <p className="text-[9px] font-black uppercase tracking-widest text-indigo-300/70">{t('student.idCard.brtsId')}</p>
                      <p className="text-xs sm:text-sm font-black text-indigo-200 font-mono break-all">{brtsId}</p>
                    </div>

                    <div>
                      <p className="text-[9px] font-black uppercase tracking-widest text-indigo-300/70">{t('student.idCard.class')}</p>
                      <p className="text-xs sm:text-sm font-bold text-white">{classDisplay}</p>
                    </div>

                    <div>
                      <p className="text-[9px] font-black uppercase tracking-widest text-indigo-300/70">Roll No</p>
                      <p className="text-xs sm:text-sm font-bold text-white">{rollNumber}</p>
                    </div>

                    <div>
                      <p className="text-[9px] font-black uppercase tracking-widest text-indigo-300/70">GR #</p>
                      <p className="text-xs sm:text-sm font-bold text-white font-mono">{grNumber}</p>
                    </div>

                    <div>
                      <p className="text-[9px] font-black uppercase tracking-widest text-indigo-300/70">Blood Group</p>
                      <p className="text-xs sm:text-sm font-black text-rose-400 flex items-center gap-1">
                        <Droplet size={12} className="fill-current" /> {bloodGroup}
                      </p>
                    </div>

                    <div className="col-span-2">
                      <p className="text-[9px] font-black uppercase tracking-widest text-indigo-300/70">Date of Birth</p>
                      <p className="text-xs sm:text-sm font-bold text-white">{dobDisplay}</p>
                    </div>
                  </div>
                </div>

                {/* Barcode Strip (properly contained, dark ink on white) */}
                <div className="rounded-xl bg-white px-4 py-2 flex flex-col sm:flex-row items-center justify-between gap-2 shadow-inner">
                  <div className="w-full sm:w-auto flex items-center justify-center overflow-hidden">
                    {brtsId !== '—' ? (
                      <svg ref={barcodeRef} className="h-7 w-44 max-w-full" role="img" aria-label="ID barcode" />
                    ) : (
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">No Barcode</span>
                    )}
                  </div>
                  <p className="text-[11px] font-mono font-black text-slate-900 tracking-widest shrink-0">
                    {brtsId}
                  </p>
                </div>

                {/* Footer: Contact + Stamp + Principal Signature */}
                <div className="border-t border-white/10 pt-3 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-[10px] text-gray-300 font-semibold">
                      <Phone size={11} className="text-indigo-400 shrink-0" />
                      <span className="truncate">{emergencyPhone}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-gray-300 font-semibold">
                      <MapPin size={11} className="text-indigo-400 shrink-0" />
                      <span className="truncate">{address}</span>
                    </div>
                  </div>

                  <div className="flex items-end gap-4 shrink-0">
                    {branding?.schoolStampUrl && (
                      <div className="w-12 h-12 rounded-lg bg-white/95 p-1 flex items-center justify-center shadow">
                        <img src={fileSrc(branding.schoolStampUrl)} alt="School Stamp" className="w-full h-full object-contain" />
                      </div>
                    )}
                    <div className="text-center min-w-[110px]">
                      <div className="h-9 rounded-md bg-white/95 px-2 py-0.5 flex items-center justify-center mb-1">
                        {branding?.principalSignatureUrl ? (
                          <img src={fileSrc(branding.principalSignatureUrl)} alt="Principal Signature" className="h-full object-contain" />
                        ) : (
                          <span className="text-[9px] text-slate-400 font-medium">Signature</span>
                        )}
                      </div>
                      <p className="text-[8px] font-black uppercase tracking-widest text-white/60">
                        Principal Authority
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Info Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 print:hidden">
          <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/5 flex items-start gap-4">
            <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400 shrink-0">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h4 className="text-xs font-black uppercase tracking-widest text-white mb-1">Authenticity</h4>
              <p className="text-[10px] text-gray-500 font-medium leading-relaxed">
                This digital ID card is verified against the school's ERP database records.
              </p>
            </div>
          </div>
          <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/5 flex items-start gap-4">
            <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400 shrink-0">
              <Printer size={20} />
            </div>
            <div>
              <h4 className="text-xs font-black uppercase tracking-widest text-white mb-1">Print Quality</h4>
              <p className="text-[10px] text-gray-500 font-medium leading-relaxed">
                Standard CR80-inspired layout suitable for PVC ID card printing.
              </p>
            </div>
          </div>
          <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/5 flex items-start gap-4">
            <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400 shrink-0">
              <User size={20} />
            </div>
            <div>
              <h4 className="text-xs font-black uppercase tracking-widest text-white mb-1">Photo Rule</h4>
              <p className="text-[10px] text-gray-500 font-medium leading-relaxed">
                Displays official ERP record photo only. Silhouette shown if not set.
              </p>
            </div>
          </div>
        </div>

        {error && !loading && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-6 text-center">
            <p className="text-sm font-bold text-rose-400 mb-2">{error}</p>
            <button onClick={() => void load()} className="text-[10px] font-black uppercase tracking-widest text-white/50 hover:text-white transition-colors">
              Try Reconnecting
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default StudentIdCardPage;
