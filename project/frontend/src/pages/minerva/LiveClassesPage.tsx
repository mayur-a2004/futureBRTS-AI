// ── Live Classes Page ────────────────────────────────────────────────────────
// Displays live, upcoming, and completed classes for the student.
// It uses real API data without mock fallbacks.

import React, { useCallback, useEffect, useState } from 'react';
import {
  Video, Loader2, RefreshCw, Play, Clock, CheckCircle2,
  ExternalLink, Calendar, User, BookOpen, AlertCircle
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/i18n';
import { cn } from '@/utils/cn';

interface LiveClass {
  id: string;
  title: string;
  subject: string;
  teacherName: string;
  startTime: string;
  endTime: string;
  status: 'LIVE' | 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';
  meetingUrl?: string;
  recordingUrl?: string;
  thumbnailUrl?: string;
}

export const LiveClassesPage: React.FC = () => {
  const { token } = useAuth() as any;
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [classes, setClasses] = useState<LiveClass[]>([]);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'today' | 'upcoming' | 'completed'>('today');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/integrations/erp/live-classes', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const body = await res.json();
      if (body.success) {
        setClasses(body.data || []);
      } else {
        setError(body.message || t('liveClasses.error'));
      }
    } catch (err: any) {
      setError(err.message || 'Connection error');
    } finally {
      setLoading(false);
    }
  }, [token, t]);

  useEffect(() => { void load(); }, [load]);

  const startOf = (c: any) => c.startAt || c.startTime || '';
  const isToday = (d: string) => {
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return false;
    const now = new Date();
    return dt.getFullYear() === now.getFullYear() && dt.getMonth() === now.getMonth() && dt.getDate() === now.getDate();
  };

  const filtered = classes.filter((c: any) => {
    const s = startOf(c);
    if (activeTab === 'today') return c.status === 'LIVE' || (c.status === 'SCHEDULED' && isToday(s));
    if (activeTab === 'upcoming') return c.status === 'SCHEDULED' && !isToday(s);
    return c.status === 'COMPLETED' || c.status === 'ENDED';
  });

  const formatTime = (d: string) => {
    const dt = new Date(d);
    return isNaN(dt.getTime()) ? '—' : dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };
  const formatDate = (d: string) => {
    const dt = new Date(d);
    return isNaN(dt.getTime()) ? '—' : dt.toLocaleDateString([], { day: '2-digit', month: 'short' });
  };

  return (
    <div className="min-h-screen bg-[#05030a] text-white p-4 sm:p-8 font-inter relative overflow-x-hidden pb-28">
      {/* Background Decor */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-indigo-600/5 rounded-full blur-[120px] pointer-events-none" />

      <div className="max-w-6xl mx-auto relative z-10 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-6">
          <div>
            <h1 className="text-2xl font-black italic uppercase tracking-tight text-white flex items-center gap-3">
              <span className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                <Video size={24} />
              </span>
              {t('liveClasses.title')}
            </h1>
            <p className="text-xs font-medium text-gray-500 mt-2 uppercase tracking-[0.2em]">{t('liveClasses.subtitle')}</p>
          </div>
          <button
            onClick={() => void load()}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-gray-300 font-bold text-xs uppercase tracking-widest transition-all"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
            Sync
          </button>
        </div>

        {/* Tabs */}
        <div className="flex p-1 gap-1 bg-white/5 rounded-2xl w-fit">
          {[
            { id: 'today', label: t('liveClasses.tab.today'), icon: Play },
            { id: 'upcoming', label: t('liveClasses.tab.upcoming'), icon: Calendar },
            { id: 'completed', label: t('liveClasses.tab.completed'), icon: CheckCircle2 },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all",
                activeTab === tab.id ? "bg-indigo-600 text-white shadow-lg" : "text-gray-500 hover:text-gray-300"
              )}
            >
              <tab.icon size={14} />
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map(i => <div key={i} className="h-64 rounded-3xl bg-white/5 animate-pulse border border-white/5" />)}
          </div>
        ) : error ? (
          <div className="p-12 text-center rounded-[2rem] border border-rose-500/20 bg-rose-500/5">
            <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-4" />
            <p className="text-sm font-bold text-rose-400">{error}</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-24 text-center rounded-[3rem] border-2 border-dashed border-white/5 bg-white/[0.02]">
            <div className="max-w-xs mx-auto space-y-4 opacity-30">
              <Video size={48} className="mx-auto" />
              <p className="text-xs font-black uppercase tracking-widest">{t('liveClasses.noData')}</p>
              <p className="text-[10px] font-medium">{t('liveClasses.empty')}</p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((c) => (
              <div key={(c as any).liveClassId || c.id} className="group relative rounded-[2rem] bg-white/[0.03] border border-white/5 hover:border-indigo-500/30 transition-all overflow-hidden flex flex-col">
                {activeTab === 'today' && (
                  <div className="absolute top-4 right-4 z-20">
                    <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-600 text-[10px] font-black uppercase tracking-widest animate-pulse shadow-lg">
                      <span className="w-1.5 h-1.5 rounded-full bg-white" />
                      LIVE
                    </span>
                  </div>
                )}

                <div className="p-6 space-y-4 flex-1">
                  <div className="flex items-center gap-3 text-indigo-400">
                    <BookOpen size={16} />
                    <span className="text-[10px] font-black uppercase tracking-widest">{c.subject}</span>
                  </div>

                  <h3 className="text-lg font-black text-white leading-tight group-hover:text-indigo-400 transition-colors line-clamp-2">
                    {c.title}
                  </h3>

                  <div className="flex items-center gap-3 text-gray-400">
                    <User size={14} />
                    <span className="text-xs font-bold">{c.teacherName}</span>
                  </div>

                  <div className="pt-4 border-t border-white/5 grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <p className="text-[9px] font-black uppercase tracking-widest text-gray-500">Date</p>
                      <p className="text-xs font-bold text-white">{formatDate(startOf(c))}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[9px] font-black uppercase tracking-widest text-gray-500">Timing</p>
                      <p className="text-xs font-bold text-white font-mono">{formatTime(startOf(c))}</p>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-white/5 border-t border-white/5">
                  {activeTab === 'today' ? (
                    <a
                      href={c.meetingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-[10px] uppercase tracking-widest transition-all shadow-lg shadow-indigo-600/20"
                    >
                      <Play size={14} className="fill-current" />
                      {t('liveClasses.join')}
                    </a>
                  ) : activeTab === 'completed' && c.recordingUrl ? (
                    <a
                      href={c.recordingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-black text-[10px] uppercase tracking-widest transition-all"
                    >
                      <Video size={14} />
                      {t('liveClasses.watchRecording')}
                    </a>
                  ) : (
                    <div className="flex items-center justify-center gap-2 w-full py-3 text-gray-500 text-[10px] font-black uppercase tracking-widest">
                      <Clock size={14} />
                      {t('liveClasses.status.scheduled')}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default LiveClassesPage;
