// ── THE PORTAL OF THE STUDENT ──────────────────────────────────────────────────
// The screen a student opens to see their school life: the attendance, the homework, the results,
// the fees and the timetable. Every number on this screen comes from the server (the ERP of the
// school when the school uses it, BRTS otherwise). Nothing is written in this file: an empty
// database shows an empty screen and a zero count, never a made-up number.

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle, BookOpen, CalendarDays, CheckCircle2, ClipboardList, Coins, Loader2,
  Percent, RefreshCw, Trophy, UserRound,
} from 'lucide-react';
import { studentPortalApi, PortalAttendance, PortalHomework, PortalResult, PortalFees, PortalTimetableRow } from '@/api/studentPortal.api';
import { useAuth } from '@/context/AuthContext';
import { LanguageSwitcher } from '@/components/common/LanguageSwitcher';
import { useI18n } from '@/i18n';

const dayLabel = (d: string) => {
  if (!d) return '';
  const date = new Date(d);
  if (isNaN(date.getTime())) return d;
  return date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
};

const dateLabel = (d: string | null) => (d ? dayLabel(String(d).slice(0, 10)) : '—');

const statusTone = (s: string) => {
  const v = String(s || '').toUpperCase();
  if (v === 'PRESENT' || v === 'GRADED' || v === 'REVIEWED' || v === 'PAID') return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30';
  if (v === 'ABSENT') return 'text-red-400 bg-red-500/10 border-red-500/30';
  if (v === 'LATE' || v === 'SUBMITTED' || v === 'PENDING') return 'text-amber-400 bg-amber-500/10 border-amber-500/30';
  if (v === 'LEAVE') return 'text-sky-400 bg-sky-500/10 border-sky-500/30';
  return 'text-slate-400 bg-slate-500/10 border-slate-500/30';
};

const Card = ({ title, icon, children, action }: any) => (
  <section className="bg-gray-900/50 border border-gray-800 rounded-2xl shadow-xl overflow-hidden">
    <header className="flex items-center justify-between gap-3 px-5 py-3 border-b border-gray-800">
      <h2 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-gray-200">
        <span className="text-indigo-400">{icon}</span>{title}
      </h2>
      {action}
    </header>
    <div className="p-5">{children}</div>
  </section>
);

const Empty = ({ what }: { what: string }) => (
  <p className="text-xs text-gray-500 py-6 text-center">There is no {what} yet.</p>
);

const Stat = ({ label, value, note }: { label: string; value: string; note?: string }) => (
  <div className="rounded-xl border border-gray-800 bg-gray-900/40 px-4 py-3">
    <p className="text-[10px] font-black uppercase text-gray-500">{label}</p>
    <p className="text-xl font-black text-white mt-1">{value}</p>
    {note ? <p className="text-[10px] text-gray-500 mt-0.5">{note}</p> : null}
  </div>
);

export const StudentPortalPage: React.FC = () => {
  const { user } = useAuth() as any;
  const { t } = useI18n();

  const [attendance, setAttendance] = useState<PortalAttendance | null>(null);
  const [homework, setHomework] = useState<PortalHomework | null>(null);
  const [results, setResults] = useState<PortalResult[]>([]);
  const [fees, setFees] = useState<PortalFees[] | null>(null);
  const [feesError, setFeesError] = useState('');
  const [timetable, setTimetable] = useState<PortalTimetableRow[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [source, setSource] = useState<string>('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setFeesError('');

    const [a, h, r, f, t] = await Promise.all([
      studentPortalApi.attendance(),
      studentPortalApi.homework(),
      studentPortalApi.results(),
      studentPortalApi.fees(),
      studentPortalApi.timetable(),
    ]);

    const firstError = [a, h, r, t].find((x) => !x.success);
    if (firstError) {
      setError(firstError.message || firstError.error || 'The data could not be read.');
    }

    if (a.success) setAttendance(a.data);
    if (h.success) setHomework(h.data);
    if (r.success) setResults(Array.isArray(r.data) ? r.data : []);
    if (f.success) { setFees(Array.isArray(f.data) ? f.data : []); }
    else setFeesError(f.message || f.error || 'The fees could not be read.');
    if (t.success) setTimetable(Array.isArray(t.data) ? t.data : []);

    setSource(a.source || h.source || r.source || '');
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const displayName = user
    ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'Student'
    : 'Student';

  const feeRows = fees || [];
  const feeTotal = feeRows.reduce((s, f) => s + (Number(f.total) || 0), 0);
  const feePaid = feeRows.reduce((s, f) => s + (Number(f.paid) || 0), 0);
  const feeDue = feeRows.reduce((s, f) => s + (Number(f.due) || 0), 0);

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 px-4 py-6 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-5">

        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-black text-white flex items-center gap-2">
              <UserRound className="w-5 h-5 text-indigo-400" /> {displayName}
            </h1>
            <p className="text-[11px] text-gray-500 mt-0.5 mb-1">{t('portal.title')}</p>
            <p className="text-[11px] text-gray-500 mt-0.5">
              {user?.schoolName ? `${user.schoolName} · ` : ''}
              {user?.standard ? `Class ${String(user.standard).replace(/^class_/i, '')}` : ''}
              {user?.section ? ` · Section ${user.section}` : ''}
              {user?.rollNumber ? ` · Roll ${user.rollNumber}` : ''}
              {source ? ` · ${source === 'ERP' ? t('portal.schoolErp') : 'BRTS'}` : ''}
            </p>
          </div>
          <LanguageSwitcher className="text-gray-400" />
          <button
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-700 px-3 py-2 text-xs font-bold text-gray-300 hover:bg-gray-800 disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            {t('portal.refresh')}
          </button>
        </header>

        {error ? (
          <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : null}

        {/* The numbers that the server really counted */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat
            label={t('portal.attendance')}
            value={attendance?.rate == null ? '—' : `${attendance.rate}%`}
            note={attendance ? `${attendance.presentDays} / ${attendance.workingDays} ${t('common.days')}` : undefined}
          />
          <Stat
            label={`${t('portal.homework')} · ${t('portal.open')}`}
            value={String(homework?.pending.length ?? 0)}
            note={`${homework?.submitted.length ?? 0} ${t('portal.handedIn')}`}
          />
          <Stat
            label={t('portal.results')}
            value={String(results.length)}
            note={t('portal.marks')}
          />
          <Stat
            label={`${t('portal.fees')} · ${t('portal.dueAmount')}`}
            value={feesError ? '—' : String(feeDue)}
            note={feesError ? t('common.notConnected') : `${feePaid} / ${feeTotal} ${t('portal.paid')}`}
          />
        </div>

        <div className="grid lg:grid-cols-2 gap-5">

          {/* ATTENDANCE */}
          <Card title={t('portal.attendance')} icon={<CheckCircle2 className="w-4 h-4" />}>
            {!attendance ? (
              <Empty what={t('portal.attendance')} />
            ) : attendance.records.length === 0 ? (
              <Empty what={t('portal.noAttendance')} />
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-3 text-[11px] text-gray-400 mb-3">
                  <span>{t('portal.present')} <b className="text-emerald-400">{attendance.presentDays}</b></span>
                  <span>{t('portal.absent')} <b className="text-red-400">{attendance.absentDays}</b></span>
                  <span>{t('portal.late')} <b className="text-amber-400">{attendance.lateDays}</b></span>
                  <span>{t('portal.leave')} <b className="text-sky-400">{attendance.leaveDays}</b></span>
                  <span className="ml-auto flex items-center gap-1"><Percent className="w-3 h-3" />{attendance.rate == null ? '—' : `${attendance.rate}%`}</span>
                </div>
                <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                  {attendance.records.map((r) => (
                    <div key={r.date} className="flex items-center justify-between gap-3 rounded-lg border border-gray-800 px-3 py-2">
                      <span className="text-xs text-gray-300">{dayLabel(r.date)}</span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-black ${statusTone(r.status)}`}>{r.status || 'NOT_MARKED'}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>

          {/* HOMEWORK */}
          <Card title={t('portal.homework')} icon={<ClipboardList className="w-4 h-4" />}>
            {!homework ? (
              <Empty what={t('portal.homework')} />
            ) : homework.pending.length === 0 && homework.submitted.length === 0 ? (
              <Empty what={t('portal.noHomework')} />
            ) : (
              <div className="space-y-4">
                {homework.pending.length ? (
                  <div>
                    <p className="text-[10px] font-black uppercase text-gray-500 mb-2">{t('portal.open')} ({homework.pending.length})</p>
                    <div className="space-y-2">
                      {homework.pending.map((h) => (
                        <div key={h.id} className="rounded-lg border border-gray-800 px-3 py-2">
                          <p className="text-xs font-bold text-gray-200">{h.title}</p>
                          <p className="text-[10px] text-gray-500 mt-0.5">
                            {h.subject}{h.chapter ? ` · ${h.chapter}` : ''} · {t('portal.due')} {dateLabel(h.dueDate)}
                            {h.maxScore ? ` · ${h.maxScore} ${t('portal.marks')}` : ''}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
                {homework.submitted.length ? (
                  <div>
                    <p className="text-[10px] font-black uppercase text-gray-500 mb-2">{t('portal.handedIn')} ({homework.submitted.length})</p>
                    <div className="space-y-2">
                      {homework.submitted.map((h) => (
                        <div key={h.id} className="rounded-lg border border-gray-800 px-3 py-2 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-gray-200 truncate">{h.title}</p>
                            <p className="text-[10px] text-gray-500 mt-0.5">
                              {h.subject} · {dateLabel(h.submittedAt)}
                              {h.score != null ? ` · ${h.score}/${h.maxScore}` : ''}
                            </p>
                          </div>
                          <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-black ${statusTone(h.status)}`}>{h.status}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </Card>

          {/* RESULTS */}
          <Card title={t('portal.results')} icon={<Trophy className="w-4 h-4" />}>
            {results.length === 0 ? (
              <Empty what={t('portal.noResults')} />
            ) : (
              <div className="space-y-2">
                {results.map((r) => (
                  <div key={r.id} className="rounded-lg border border-gray-800 px-3 py-2">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs font-bold text-gray-200 truncate">{r.title || r.subject}</p>
                      <span className="text-xs font-black text-indigo-300 shrink-0">
                        {r.score}{r.maxScore ? `/${r.maxScore}` : ''}
                      </span>
                    </div>
                    <p className="text-[10px] text-gray-500 mt-0.5">
                      {r.kind} · {r.subject} · {dateLabel(r.publishedAt)}
                      {r.percentage != null ? ` · ${r.percentage}%` : ''}
                    </p>
                    {r.teacherRemarks ? <p className="text-[10px] text-gray-400 mt-1">{r.teacherRemarks}</p> : null}
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* FEES */}
          <Card title={t('portal.fees')} icon={<Coins className="w-4 h-4" />}>
            {feesError ? (
              <p className="text-xs text-amber-300 py-4 text-center">{feesError}</p>
            ) : feeRows.length === 0 ? (
              <Empty what={t('portal.noFees')} />
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <Stat label={t('portal.total')} value={String(feeTotal)} />
                  <Stat label={t('portal.paid')} value={String(feePaid)} />
                  <Stat label={t('portal.dueAmount')} value={String(feeDue)} />
                </div>
                {feeRows.flatMap((f) => f.installments || []).map((i, idx) => (
                  <div key={`${i.num ?? idx}`} className="flex items-center justify-between gap-3 rounded-lg border border-gray-800 px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-gray-200 truncate">{i.title}</p>
                      <p className="text-[10px] text-gray-500 mt-0.5">due {dateLabel(i.dueDate)}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-bold text-gray-200">{i.amount}</p>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-black ${statusTone(i.status)}`}>{i.status || 'PENDING'}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* TIMETABLE */}
          <Card title={t('portal.timetable')} icon={<CalendarDays className="w-4 h-4" />} action={
            timetable.length ? <span className="text-[10px] text-gray-500">{timetable.length} {t('portal.periods')}</span> : null
          }>
            {timetable.length === 0 ? (
              <Empty what={t('portal.noTimetable')} />
            ) : (
              <div className="space-y-1.5 max-h-96 overflow-y-auto pr-1">
                {timetable.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-3 rounded-lg border border-gray-800 px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-gray-200 truncate">{t.subject}</p>
                      <p className="text-[10px] text-gray-500 mt-0.5">
                        {t.day}{t.period ? ` · period ${t.period}` : ''}{t.startTime ? ` · ${t.startTime}` : ''}
                        {t.teacherName ? ` · ${t.teacherName}` : ''}{t.room ? ` · ${t.room}` : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

        </div>

        <p className="text-[10px] text-gray-600 text-center pt-2 flex items-center justify-center gap-1">
          <BookOpen className="w-3 h-3" /> {t('portal.connectedTo')}
        </p>
      </div>
    </div>
  );
};

export default StudentPortalPage;
