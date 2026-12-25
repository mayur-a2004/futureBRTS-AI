// ── Exam Hall Ticket Redesign ────────────────────────────────────────────────
// Official printable Admit Card with high-density security styling.
// (C) 2026 Future Builder ERP

import React, { useCallback, useEffect, useState, useRef } from 'react';
import {
  Ticket, Loader2, RefreshCw, Printer, Download, Calendar,
  MapPin, User, Hash, School as SchoolIcon, ShieldAlert,
  Clock, CheckCircle2, ChevronRight, FileCheck, Info
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { studentPortalApi, PortalHallTicket, PortalBranding } from '@/api/studentPortal.api';
import { fileSrc, photoSrc } from '@/utils/fileUrl';
import { useI18n } from '@/i18n';
import html2pdf from 'html2pdf.js';

export const HallTicketsPage: React.FC = () => {
  const { user } = useAuth() as any;
  const { t } = useI18n();
  const [tickets, setTickets] = useState<PortalHallTicket[]>([]);
  const [branding, setBranding] = useState<PortalBranding | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedTicket, setSelectedTicket] = useState<PortalHallTicket | null>(null);

  const printRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [tRes, bRes] = await Promise.all([
        studentPortalApi.hallTickets(),
        studentPortalApi.schoolBranding()
      ]);

      if (tRes.success) setTickets(Array.isArray(tRes.data) ? tRes.data : []);
      if (bRes.success) setBranding(bRes.data);

      if (!tRes.success) {
        setError(tRes.message || t('student.hallTickets.error'));
      }
    } catch (err: any) {
      setError(err.message || 'Connection error');
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  const handleDownload = async () => {
    if (!printRef.current || !selectedTicket) return;
    const opt = {
      margin: 5,
      filename: `HallTicket_${selectedTicket.hallTicketNo}.pdf`,
      image: { type: 'jpeg' as const, quality: 0.98 },
      html2canvas: { scale: 2.5, useCORS: true },
      jsPDF: { unit: 'mm' as const, format: 'a4' as const, orientation: 'portrait' as const }
    };
    try {
      await html2pdf().set(opt).from(printRef.current).save();
    } catch (e) { console.error(e); }
  };

  const statusTone = (s: string) => {
    const v = String(s || '').toUpperCase();
    if (v === 'ISSUED' || v === 'ACTIVE' || v === 'VALID') return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30';
    if (v === 'PENDING') return 'text-amber-400 bg-amber-500/10 border-amber-500/30';
    return 'text-slate-400 bg-slate-500/10 border-slate-500/30';
  };

  const formatDate = (d: string | null) =>
    d ? new Date(d).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

  return (
    <div className="min-h-screen bg-[#05030a] text-white p-4 sm:p-8 font-inter relative overflow-x-hidden pb-28">
      {/* Background Glows */}
      <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-indigo-600/5 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-[400px] h-[400px] bg-purple-600/5 rounded-full blur-[140px] pointer-events-none" />

      <div className="max-w-5xl mx-auto relative z-10 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-6">
          <div>
            <h1 className="text-2xl font-black italic uppercase tracking-tight text-white flex items-center gap-3">
              <span className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                <Ticket size={24} />
              </span>
              {t('student.hallTickets.title')}
            </h1>
            <p className="text-xs font-medium text-gray-500 mt-2 uppercase tracking-[0.2em]">{t('student.hallTickets.subtitle')}</p>
          </div>
          <button
            onClick={() => void load()}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-gray-300 font-bold text-xs uppercase tracking-widest transition-all"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[1, 2].map(i => <div key={i} className="h-64 rounded-3xl bg-white/5 animate-pulse" />)}
          </div>
        ) : tickets.length === 0 ? (
          <div className="p-20 text-center rounded-[3rem] border-2 border-dashed border-white/5 bg-white/[0.02]">
            <div className="max-w-xs mx-auto space-y-4 opacity-40">
              <div className="w-20 h-20 bg-indigo-500/10 rounded-full flex items-center justify-center mx-auto text-indigo-400">
                <Calendar size={40} />
              </div>
              <div>
                <p className="text-sm font-black uppercase tracking-[0.2em] text-white">{t('student.hallTickets.noData')}</p>
                <p className="text-xs font-medium text-gray-500 mt-2">{t('student.hallTickets.empty')}</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {tickets.map((ticket) => (
              <div
                key={ticket.hallTicketNo}
                onClick={() => setSelectedTicket(ticket)}
                className="group p-6 rounded-[2.5rem] bg-white/[0.03] border border-white/5 hover:border-indigo-500/30 transition-all cursor-pointer relative overflow-hidden"
              >
                {/* Visual Accent */}
                <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 rounded-bl-[100%] group-hover:bg-indigo-500/10 transition-colors" />

                <div className="relative z-10 space-y-5">
                  <div className="flex justify-between items-start">
                    <div className="space-y-1">
                      <span className={`px-2.5 py-0.5 rounded-full border text-[9px] font-black uppercase tracking-[0.1em] ${statusTone(ticket.status)}`}>
                        {ticket.status || 'ISSUED'}
                      </span>
                      <h3 className="text-lg font-black text-white group-hover:text-indigo-400 transition-colors truncate">
                        {ticket.examType || 'Term Examination'}
                      </h3>
                    </div>
                    <div className="p-2 rounded-xl bg-white/5 text-gray-400 group-hover:bg-indigo-500 group-hover:text-white transition-all">
                       <ChevronRight size={18} />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <p className="text-[9px] font-black uppercase tracking-widest text-gray-500">Hall Ticket No</p>
                      <p className="text-sm font-bold font-mono text-white tracking-tighter">{ticket.hallTicketNo}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[9px] font-black uppercase tracking-widest text-gray-500">Academic Year</p>
                      <p className="text-sm font-bold text-white">{ticket.academicYear}</p>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-white/5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                       <div className="flex -space-x-2">
                          {ticket.subjects?.slice(0, 3).map((s, idx) => (
                            <div key={idx} className="w-7 h-7 rounded-full bg-indigo-500/20 border-2 border-[#05030a] flex items-center justify-center text-[10px] font-black text-indigo-400">
                               {s.subjectName?.[0]}
                            </div>
                          ))}
                       </div>
                       <span className="text-[10px] font-bold text-gray-500">
                          {ticket.subjects?.length} {t('student.hallTickets.subject')}s
                       </span>
                    </div>
                    <p className="text-[10px] font-black text-white/40 uppercase tracking-widest">Tap to view</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Hall Ticket Detail View / Modal */}
        {selectedTicket && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-xl p-4 overflow-y-auto">
            <div className="max-w-3xl w-full my-auto animate-in slide-in-from-bottom-4 duration-300">
               {/* Controls */}
               <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-black uppercase tracking-[0.2em] text-white/60 flex items-center gap-2">
                     <ShieldAlert size={14} className="text-indigo-400" /> Secure Examination Document
                  </h3>
                  <div className="flex items-center gap-2">
                    <button onClick={handleDownload} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-gray-300 hover:text-white transition-colors text-xs font-bold uppercase tracking-widest">
                      <Download size={16} /> Save
                    </button>
                    <button onClick={() => window.print()} className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-gray-300 hover:text-white transition-colors">
                      <Printer size={18} />
                    </button>
                    <button onClick={() => setSelectedTicket(null)} className="p-2.5 rounded-xl bg-[#05030a] border border-white/10 text-gray-300 hover:text-rose-400 transition-colors">
                      <RefreshCw size={18} className="rotate-45" />
                    </button>
                  </div>
               </div>

               {/* Admit Card Layout (Official A4 style) */}
               <div ref={printRef} className="bg-white rounded-[2rem] text-[#0f172a] overflow-hidden shadow-2xl relative">
                  {/* High-security background pattern */}
                  <div className="absolute inset-0 opacity-[0.03] pointer-events-none" style={{backgroundImage: 'repeating-linear-gradient(45deg, #000 0, #000 1px, transparent 0, transparent 50%)', backgroundSize: '10px 10px'}} />

                  {/* Card Header */}
                  <div className="p-8 border-b-4 border-[#0f172a] bg-gray-50 flex justify-between items-center relative">
                     <div className="flex items-center gap-5">
                        <div className="w-16 h-16 bg-[#0f172a] rounded-2xl flex items-center justify-center p-2 shadow-xl">
                           {branding?.logoUrl ? (
                             <img src={fileSrc(branding.logoUrl)} className="w-full h-full object-contain" />
                           ) : <SchoolIcon className="text-white w-8 h-8" />}
                        </div>
                        <div>
                           <h2 className="text-xl font-black uppercase tracking-tight leading-tight">{branding?.name || user.schoolName || 'Future Builder ERP'}</h2>
                           <p className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400 mt-1">{branding?.address || user.city}</p>
                           <div className="inline-flex mt-2 px-3 py-1 rounded bg-[#0f172a] text-white text-[9px] font-black uppercase tracking-[0.1em]">Official Admit Card</div>
                        </div>
                     </div>
                     <div className="text-right">
                        <div className="inline-block p-2 border-2 border-[#0f172a] rounded-lg">
                           <p className="text-[8px] font-black uppercase text-gray-400 mb-0.5">Exam Session</p>
                           <p className="text-sm font-black uppercase tracking-tight">{selectedTicket.academicYear}</p>
                        </div>
                     </div>
                  </div>

                  {/* Student Persona Area */}
                  <div className="px-8 py-6 bg-white border-b border-gray-100 flex gap-8 items-center">
                     <div className="w-28 h-32 bg-gray-100 rounded-xl border-2 border-gray-200 overflow-hidden shrink-0 shadow-inner">
                        <img src={photoSrc(user.avatarUrl || user.avatar)} className="w-full h-full object-cover" />
                     </div>
                     <div className="flex-1 grid grid-cols-2 gap-y-4 gap-x-8">
                        <div>
                           <p className="text-[8px] font-black uppercase text-gray-400 mb-0.5">Student Name</p>
                           <p className="text-base font-black uppercase tracking-tight border-b border-gray-100 pb-1">{user.name}</p>
                        </div>
                        <div>
                           <p className="text-[8px] font-black uppercase text-gray-400 mb-0.5">Examination</p>
                           <p className="text-base font-black uppercase tracking-tight border-b border-gray-100 pb-1">{selectedTicket.examType}</p>
                        </div>
                        <div>
                           <p className="text-[8px] font-black uppercase text-gray-400 mb-0.5">Roll Number</p>
                           <p className="text-base font-black border-b border-gray-100 pb-1 font-mono">{selectedTicket.hallTicketNo}</p>
                        </div>
                        <div>
                           <p className="text-[8px] font-black uppercase text-gray-400 mb-0.5">Class / Section</p>
                           <p className="text-base font-black border-b border-gray-100 pb-1">{selectedTicket.standardGrade} - {selectedTicket.section}</p>
                        </div>
                     </div>
                  </div>

                  {/* Schedule Table */}
                  <div className="p-8">
                     <div className="rounded-2xl border-2 border-[#0f172a]/10 overflow-hidden">
                        <table className="w-full text-left border-collapse">
                           <thead>
                              <tr className="bg-[#0f172a] text-white">
                                 <th className="px-5 py-3 text-[9px] font-black uppercase tracking-widest">Date & Time</th>
                                 <th className="px-5 py-3 text-[9px] font-black uppercase tracking-widest">Subject Paper</th>
                                 <th className="px-5 py-3 text-[9px] font-black uppercase tracking-widest">Seating Info</th>
                                 <th className="px-5 py-3 text-[9px] font-black uppercase tracking-widest text-center">Invigilator</th>
                              </tr>
                           </thead>
                           <tbody className="divide-y divide-gray-100">
                              {selectedTicket.subjects?.map((s, idx) => (
                                 <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'}>
                                    <td className="px-5 py-4">
                                       <div className="flex items-center gap-3">
                                          <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                                             <Calendar size={14} />
                                          </div>
                                          <div>
                                             <p className="text-[11px] font-black">{formatDate(s.examDate)}</p>
                                             <p className="text-[9px] font-bold text-gray-400 uppercase tracking-tighter">{s.startTime} - {s.endTime}</p>
                                          </div>
                                       </div>
                                    </td>
                                    <td className="px-5 py-4">
                                       <p className="text-sm font-black uppercase tracking-tight text-[#0f172a]">{s.subjectName}</p>
                                       <p className="text-[8px] font-black text-gray-400 uppercase tracking-[0.2em] mt-0.5">Code: {s.subjectName?.substring(0,3)}-{idx+101}</p>
                                    </td>
                                    <td className="px-5 py-4">
                                       <div className="space-y-0.5">
                                          <div className="flex items-center gap-1.5 text-[10px] font-bold">
                                             <MapPin size={10} className="text-indigo-400" /> Room: {s.roomNo}
                                          </div>
                                          <div className="flex items-center gap-1.5 text-[10px] font-bold">
                                             <User size={10} className="text-indigo-400" /> Seat: {s.seatNo}
                                          </div>
                                       </div>
                                    </td>
                                    <td className="px-5 py-4 text-center">
                                       <div className="w-20 h-8 border border-dashed border-gray-200 rounded-md mx-auto" />
                                    </td>
                                 </tr>
                              ))}
                           </tbody>
                        </table>
                     </div>

                     {/* Instructions & Footers */}
                     <div className="mt-8 grid grid-cols-5 gap-8">
                        <div className="col-span-3 space-y-4">
                           <div className="p-4 rounded-xl bg-gray-50 border border-gray-100 relative">
                              <div className="absolute -top-2 -left-2 p-1 bg-[#0f172a] rounded-lg text-white shadow-lg">
                                 <Info size={12} />
                              </div>
                              <h4 className="text-[9px] font-black uppercase tracking-widest text-[#0f172a] mb-2">Essential Instructions</h4>
                              <ul className="text-[8px] font-medium text-gray-500 space-y-1.5">
                                 <li className="flex gap-2"><span className="text-[#0f172a] font-black">•</span> Students must report to the examination hall 30 minutes prior to commencement.</li>
                                 <li className="flex gap-2"><span className="text-[#0f172a] font-black">•</span> This Admit Card and Student ID are mandatory for entry.</li>
                                 <li className="flex gap-2"><span className="text-[#0f172a] font-black">•</span> Electronic devices, smartwatches, and programmable calculators are strictly prohibited.</li>
                                 <li className="flex gap-2"><span className="text-[#0f172a] font-black">•</span> Misconduct in the exam hall will lead to immediate disqualification.</li>
                              </ul>
                           </div>
                        </div>
                        <div className="col-span-2 flex flex-col justify-end gap-6 text-center">
                           <div className="space-y-2">
                              <div className="h-14 flex items-center justify-center">
                                 {branding?.schoolStampUrl && (
                                   <img src={fileSrc(branding.schoolStampUrl)} className="h-full object-contain grayscale opacity-20" />
                                 )}
                              </div>
                              <p className="text-[8px] font-black uppercase tracking-widest text-gray-400 border-t border-gray-100 pt-2">Institutional Seal</p>
                           </div>
                           <div className="space-y-2">
                              <div className="h-14 flex items-center justify-center">
                                 {branding?.principalSignatureUrl && (
                                   <img src={fileSrc(branding.principalSignatureUrl)} className="h-full object-contain mix-blend-multiply" />
                                 )}
                              </div>
                              <p className="text-[8px] font-black uppercase tracking-widest text-gray-400 border-t border-gray-100 pt-2">Controller of Examinations</p>
                           </div>
                        </div>
                     </div>
                  </div>

                  {/* High-speed Tracking Bar */}
                  <div className="h-12 bg-gray-50 border-t border-gray-100 flex items-center px-8 justify-between">
                     <div className="flex gap-4">
                        <div className="flex items-center gap-1.5 text-[8px] font-black text-gray-400 uppercase tracking-widest">
                           <FileCheck size={10} className="text-emerald-500" /> Digitally Verified
                        </div>
                        <div className="flex items-center gap-1.5 text-[8px] font-black text-gray-400 uppercase tracking-widest">
                           <ShieldAlert size={10} className="text-amber-500" /> Tamper-Evident Layout
                        </div>
                     </div>
                     <p className="text-[8px] font-black font-mono text-gray-300">HT-{selectedTicket.hallTicketNo}-OS-2026-X</p>
                  </div>
               </div>
            </div>
          </div>
        )}

        {error && !loading && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-6 text-center">
            <p className="text-sm font-bold text-rose-400 mb-2">{error}</p>
            <button onClick={() => void load()} className="text-[10px] font-black uppercase tracking-widest text-white/40 hover:text-white transition-colors">
              Refresh Feed
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default HallTicketsPage;
