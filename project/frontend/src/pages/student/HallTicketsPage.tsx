// ── Hall Tickets ────────────────────────────────────────────────────────────
// Lists the exam hall tickets of the signed-in student from the ERP
// (GET /api/v1/student-portal/hall-tickets). Empty state: "No hall tickets".

import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Calendar, Loader2, RefreshCw, Ticket } from 'lucide-react';
import { studentPortalApi, PortalHallTicket } from '@/api/studentPortal.api';
import { useI18n } from '@/i18n';

const statusTone = (s: string) => {
  const v = String(s || '').toUpperCase();
  if (v === 'ISSUED' || v === 'ACTIVE' || v === 'VALID') return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30';
  if (v === 'PENDING') return 'text-amber-400 bg-amber-500/10 border-amber-500/30';
  return 'text-slate-400 bg-slate-500/10 border-slate-500/30';
};

const dateLabel = (d: string | null) => (d ? new Date(d).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

export const HallTicketsPage: React.FC = () => {
  const { t } = useI18n();
  const [tickets, setTickets] = useState<PortalHallTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const r = await studentPortalApi.hallTickets();
    if (!r.success) {
      setError(r.message || t('student.hallTickets.error'));
    } else {
      setTickets(Array.isArray(r.data) ? r.data : []);
    }
    setLoading(false);
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  return (
    <section className="min-h-screen bg-gray-950 text-gray-100 px-4 py-6 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-3 mb-1">
          <div>
            <h1 className="text-lg font-black text-white flex items-center gap-2">
              <Ticket className="w-5 h-5 text-indigo-400" /> {t('student.hallTickets.title')}
            </h1>
            <p className="text-[11px] text-gray-500">{t('student.hallTickets.subtitle')}</p>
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

        <div className="space-y-3">
          {tickets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-700 bg-gray-950/50 p-10 text-center">
              <Calendar className="w-10 h-10 text-gray-600 mx-auto mb-3" />
              <p className="text-xs font-black text-gray-400">{t('student.hallTickets.noData')}</p>
              <p className="text-[10px] text-gray-600 mt-1">{t('student.hallTickets.empty')}</p>
            </div>
          ) : (
            tickets.map((ticket) => (
              <div key={ticket.hallTicketNo} className="rounded-xl border border-gray-800 bg-gray-900/50 shadow-xl overflow-hidden">
                <div className="border-b border-gray-800 bg-indigo-900/20 px-5 py-3">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h2 className="text-base font-black text-white truncate">{ticket.hallTicketNo || ticket.examType || 'Hall Ticket'}</h2>
                    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-black ${statusTone(ticket.status)}`}>
                      {ticket.status || 'ISSUED'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400">
                    <span className="font-black uppercase text-[10px] mr-1">{t('student.hallTickets.examType')}</span>{ticket.examType || '—'}
                    &nbsp;·&nbsp;
                    <span className="font-black uppercase text-[10px] mr-1">{t('student.hallTickets.academicYear')}</span>{ticket.academicYear || '—'}
                  </p>
                </div>
                <div className="p-4 space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-lg border border-gray-800 bg-gray-800/50">
                      <p className="text-[10px] font-black uppercase text-gray-500">{t('student.hallTickets.seatNo')}</p>
                      <p className="text-gray-200 font-mono">{ticket.subjects?.[0]?.seatNo || '—'}</p>
                    </div>
                    <div className="p-3 rounded-lg border border-gray-800 bg-gray-800/50">
                      <p className="text-[10px] font-black uppercase text-gray-500">{t('student.hallTickets.roomNo')}</p>
                      <p className="text-gray-200 font-mono">{ticket.subjects?.[0]?.roomNo || '—'}</p>
                    </div>
                    <div className="p-3 rounded-lg border border-gray-800 bg-gray-800/50">
                      <p className="text-[10px] font-black uppercase text-gray-500">{t('student.hallTickets.examDate')}</p>
                      <p className="text-gray-200 font-mono">{dateLabel(ticket.subjects?.[0]?.examDate || null)}</p>
                    </div>
                    <div className="p-3 rounded-lg border border-gray-800 bg-gray-800/50">
                      <p className="text-[10px] font-black uppercase text-gray-500">{t('student.hallTickets.marks')}</p>
                      <p className="text-gray-200 font-mono">
                        {ticket.subjects?.[0]?.maxMarks != null ? ticket.subjects[0].maxMarks : '—'} /
                        {ticket.subjects?.[0]?.passMarks != null ? ticket.subjects[0].passMarks : '—'}
                      </p>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-gray-800">
                    <p className="text-[10px] font-black uppercase text-gray-500 mb-2">{t('student.hallTickets.subject')}</p>
                    <div className="space-y-1.5">
                      {ticket.subjects?.length ? (
                        ticket.subjects.map((s) => (
                          <div key={s.subjectName} className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-gray-800 bg-gray-800/30">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-gray-200 truncate">{s.subjectName || '—'}</p>
                              <p className="text-[10px] text-gray-500 mt-0.5">
                                {dateLabel(s.examDate || null)} · {s.startTime || '—'}{s.endTime ? ` - ${s.endTime}` : ''}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-xs font-black text-gray-200">{s.seatNo || '—'}</p>
                              <p className="text-[10px] text-gray-500">{s.roomNo || '—'}</p>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="px-3 py-2 text-xs text-gray-500 text-center">No subjects listed.</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
};

export default HallTicketsPage;
